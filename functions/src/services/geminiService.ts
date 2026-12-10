import { GoogleGenAI } from "@google/genai";
import {
  GeminiImageAnalysis,
  GeminiImageAnalysisSchema,
  GeminiMatchComparison,
  GeminiMatchComparisonSchema,
  GeminiVerificationAdvisory,
  GeminiVerificationAdvisorySchema,
  ITEM_CATEGORIES,
  ItemRecord,
  VerificationAnswer
} from "../types/domain.js";
import { clampScore, normalizeStringArray, redactSensitiveText } from "../utils/sanitization.js";

export interface ImageInputPayload {
  base64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface GeminiDetectiveClient {
  analyzeItemReport(params: {
    itemName: string;
    reportType: "lost" | "found";
    userCategory: string;
    userBrand?: string;
    userColor: string;
    userDescription: string;
    confidentialDetails: string;
    image?: ImageInputPayload;
  }): Promise<GeminiImageAnalysis>;

  compareItemsForMatch(params: {
    lostItem: ItemRecord;
    lostSecret: string;
    foundItem: ItemRecord;
    foundSecret: string;
    lostImage?: ImageInputPayload;
    foundImage?: ImageInputPayload;
  }): Promise<GeminiMatchComparison>;

  assessVerificationAnswers(params: {
    lostItem: ItemRecord;
    foundItem: ItemRecord;
    expectedTraitsSummary: string;
    foundSecret: string;
    answers: VerificationAnswer[];
  }): Promise<GeminiVerificationAdvisory>;
}

const IMAGE_ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    category: {
      type: "string",
      enum: [...ITEM_CATEGORIES]
    },
    colors: {
      type: "array",
      items: { type: "string" }
    },
    visibleCharacteristics: {
      type: "array",
      items: { type: "string" }
    },
    publicSummary: {
      type: "string"
    },
    privateVerificationClues: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: [
    "category",
    "colors",
    "visibleCharacteristics",
    "publicSummary",
    "privateVerificationClues"
  ]
} as const;

const MATCH_COMPARISON_JSON_SCHEMA = {
  type: "object",
  properties: {
    matchScore: { type: "number" },
    matchReasons: { type: "array", items: { type: "string" } },
    verificationQuestions: { type: "array", items: { type: "string" } },
    expectedTraitsSummary: { type: "string" },
    uncertaintyNotes: { type: "string" }
  },
  required: [
    "matchScore",
    "matchReasons",
    "verificationQuestions",
    "expectedTraitsSummary",
    "uncertaintyNotes"
  ]
} as const;

const VERIFICATION_ADVISORY_JSON_SCHEMA = {
  type: "object",
  properties: {
    advisoryConfidence: {
      type: "string",
      enum: ["high", "medium", "low"]
    },
    summary: { type: "string" },
    discrepancies: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: ["advisoryConfidence", "summary", "discrepancies"]
} as const;

function parseJsonStrict(rawText: string | null | undefined): unknown {
  if (!rawText || !rawText.trim()) {
    throw new Error("Gemini returned an empty structured output.");
  }
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(withoutFence);
}

export class GoogleGenAIDetectiveClient implements GeminiDetectiveClient {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey: string, model = process.env.GEMINI_MODEL || "gemini-4-hydrogen") {
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured.");
    }
    this.ai = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async analyzeItemReport(params: {
    itemName: string;
    reportType: "lost" | "found";
    userCategory: string;
    userBrand?: string;
    userColor: string;
    userDescription: string;
    confidentialDetails: string;
    image?: ImageInputPayload;
  }): Promise<GeminiImageAnalysis> {
    const textPrompt = [
      `Analyze this ${params.reportType} item report for a campus lost-and-found platform.`,
      `Item name: ${params.itemName}`,
      `Reported category: ${params.userCategory}`,
      params.userBrand ? `Reported brand: ${params.userBrand}` : "",
      `Reported color: ${params.userColor}`,
      `Public description: ${params.userDescription}`,
      params.confidentialDetails
        ? `Private reporter note (DO NOT include in publicSummary or visibleCharacteristics): ${params.confidentialDetails}`
        : "",
      params.image
        ? "Examine the attached photograph carefully for item category, visible colors, brand/form factor, and distinguishing marks."
        : "This is a text-based report with no photograph. Extract canonical category, normalized colors, visible/reported non-sensitive characteristics, and a concise redacted publicSummary strictly from the provided details without inventing visual details.",
      "CRITICAL PRIVACY RULE: Never output ID numbers, serial numbers, phone numbers, email addresses, personal names, or private hidden contents in publicSummary or visibleCharacteristics. Place sensitive or subtle identifying details only inside privateVerificationClues."
    ]
      .filter(Boolean)
      .join("\n");

    const inputParts: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mime_type: "image/jpeg" | "image/png" | "image/webp" }
    > = [{ type: "text", text: textPrompt }];

    if (params.image) {
      inputParts.push({
        type: "image",
        data: params.image.base64,
        mime_type: params.image.mimeType
      });
    }

    const interaction = await this.ai.interactions.create({
      model: this.model,
      system_instruction:
        "You are an objective campus lost-and-found analyst. Return accurate structured JSON only, protecting user privacy in all public fields.",
      input: inputParts,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: IMAGE_ANALYSIS_JSON_SCHEMA
      }
    });

    const parsed = GeminiImageAnalysisSchema.parse(parseJsonStrict(interaction.output_text));
    return {
      category: parsed.category,
      colors: normalizeStringArray(parsed.colors, 5),
      visibleCharacteristics: normalizeStringArray(parsed.visibleCharacteristics, 8),
      publicSummary: redactSensitiveText(parsed.publicSummary),
      privateVerificationClues: parsed.privateVerificationClues.slice(0, 6)
    };
  }

  async compareItemsForMatch(params: {
    lostItem: ItemRecord;
    lostSecret: string;
    foundItem: ItemRecord;
    foundSecret: string;
    lostImage?: ImageInputPayload;
    foundImage?: ImageInputPayload;
  }): Promise<GeminiMatchComparison> {
    const prompt = [
      "Compare these LOST and FOUND campus item reports to evaluate whether they could be the same physical item.",
      "IMPORTANT: Your matchScore (0-100) indicates likelihood of a POTENTIAL match only, NEVER proof of ownership.",
      "",
      "--- LOST REPORT ---",
      `Name: ${params.lostItem.itemName}`,
      `Category: ${params.lostItem.category}`,
      params.lostItem.brand ? `Brand: ${params.lostItem.brand}` : "",
      `Color: ${params.lostItem.color} | AI colors: ${(params.lostItem.aiColors ?? []).join(", ")}`,
      `Location last seen: ${params.lostItem.location}`,
      `Timestamp lost (ISO): ${new Date(params.lostItem.timestampMs).toISOString()}`,
      `Description: ${params.lostItem.description}`,
      `AI summary: ${params.lostItem.aiSummary ?? "N/A"}`,
      `Confidential owner note: ${params.lostSecret || "None provided"}`,
      "",
      "--- FOUND REPORT ---",
      `Name: ${params.foundItem.itemName}`,
      `Category: ${params.foundItem.category}`,
      params.foundItem.brand ? `Brand: ${params.foundItem.brand}` : "",
      `Color: ${params.foundItem.color} | AI colors: ${(params.foundItem.aiColors ?? []).join(", ")}`,
      `Location found: ${params.foundItem.location}`,
      `Timestamp found (ISO): ${new Date(params.foundItem.timestampMs).toISOString()}`,
      `Description: ${params.foundItem.description}`,
      `AI summary: ${params.foundItem.aiSummary ?? "N/A"}`,
      `Confidential finder note: ${params.foundSecret || "None provided"}`,
      "",
      "Compare: image characteristics, category, color, description similarity, timestamp plausibility (found usually after lost), and location proximity.",
      "Generate 2-3 private verificationQuestions to ask the claimant. Questions MUST NOT reveal confidential answers from the found item."
    ].join("\n");

    const inputParts: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mime_type: "image/jpeg" | "image/png" | "image/webp" }
    > = [{ type: "text", text: prompt }];

    if (params.lostImage) {
      inputParts.push({ type: "text", text: "Image 1: Lost item photo" });
      inputParts.push({
        type: "image",
        data: params.lostImage.base64,
        mime_type: params.lostImage.mimeType
      });
    }
    if (params.foundImage) {
      inputParts.push({ type: "text", text: "Image 2: Found item photo" });
      inputParts.push({
        type: "image",
        data: params.foundImage.base64,
        mime_type: params.foundImage.mimeType
      });
    }

    const interaction = await this.ai.interactions.create({
      model: this.model,
      system_instruction:
        "You are a careful lost-and-found investigator. Be conservative, never auto-confirm ownership, and avoid leaking confidential clues inside verificationQuestions.",
      input: inputParts,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: MATCH_COMPARISON_JSON_SCHEMA
      }
    });

    const parsed = GeminiMatchComparisonSchema.parse(parseJsonStrict(interaction.output_text));
    return {
      matchScore: clampScore(parsed.matchScore),
      matchReasons: normalizeStringArray(parsed.matchReasons, 6),
      verificationQuestions: parsed.verificationQuestions.slice(0, 3),
      expectedTraitsSummary: parsed.expectedTraitsSummary,
      uncertaintyNotes: parsed.uncertaintyNotes
    };
  }

  async assessVerificationAnswers(params: {
    lostItem: ItemRecord;
    foundItem: ItemRecord;
    expectedTraitsSummary: string;
    foundSecret: string;
    answers: VerificationAnswer[];
  }): Promise<GeminiVerificationAdvisory> {
    const prompt = [
      "Evaluate a claimant's private ownership verification answers for an administrator review.",
      "You are ONLY providing an advisory assessment for a human administrator — never auto-approving recovery.",
      `Item: ${params.foundItem.itemName} (${params.foundItem.category})`,
      `Expected traits rubric: ${params.expectedTraitsSummary}`,
      `Confidential found note: ${params.foundSecret || "None provided"}`,
      `Lost report context: ${params.lostItem.itemName} - ${params.lostItem.description}`,
      "Claimant verification Q&A:",
      ...params.answers.map((a, idx) => `${idx + 1}. Q: ${a.prompt}\n   A: ${a.answer}`)
    ].join("\n");

    const interaction = await this.ai.interactions.create({
      model: this.model,
      system_instruction:
        "Provide an impartial advisory verification assessment for the campus administrator.",
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: VERIFICATION_ADVISORY_JSON_SCHEMA
      }
    });

    return GeminiVerificationAdvisorySchema.parse(parseJsonStrict(interaction.output_text));
  }
}
