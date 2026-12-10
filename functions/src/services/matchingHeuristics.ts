import {
  GeminiMatchComparison,
  ItemCategory,
  ItemRecord
} from "../types/domain.js";
import { clampScore } from "../utils/sanitization.js";

const RELATED_CATEGORIES: Record<ItemCategory, ItemCategory[]> = {
  "ID Card": ["Wallet & Keys"],
  Electronics: ["Bags & Accessories"],
  "Wallet & Keys": ["ID Card", "Bags & Accessories"],
  "Books & Notes": ["Bags & Accessories"],
  "Bags & Accessories": ["Electronics", "Wallet & Keys", "Books & Notes", "Clothing"],
  Clothing: ["Bags & Accessories"],
  Other: []
};

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "near",
  "lost",
  "found",
  "item",
  "that",
  "this",
  "have",
  "has",
  "was",
  "were",
  "into",
  "around"
]);

export interface HeuristicResult {
  score: number;
  reasons: string[];
}

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
  return new Set(tokens);
}

function computeTokenOverlap(a: Set<string>, b: Set<string>): string[] {
  const shared: string[] = [];
  for (const token of a) {
    if (b.has(token)) {
      shared.push(token);
    }
  }
  return shared;
}

/**
 * Computes a deterministic similarity score (0-100) between a lost and found item
 * for candidate pre-filtering (avoiding unnecessary Gemini calls) and safe fallback.
 */
export function scoreCandidateHeuristic(
  lostItem: ItemRecord,
  foundItem: ItemRecord
): HeuristicResult {
  let score = 0;
  const reasons: string[] = [];

  // 1. Category alignment (up to 30 pts)
  if (lostItem.category === foundItem.category) {
    score += 30;
    reasons.push(`Matching category (${lostItem.category})`);
  } else if (RELATED_CATEGORIES[lostItem.category]?.includes(foundItem.category)) {
    score += 10;
    reasons.push(`Related categories (${lostItem.category} / ${foundItem.category})`);
  }

  // 2. Color overlap (up to 20 pts)
  const lostColors = tokenize([lostItem.color, ...(lostItem.aiColors ?? [])].join(" "));
  const foundColors = tokenize([foundItem.color, ...(foundItem.aiColors ?? [])].join(" "));
  const sharedColors = computeTokenOverlap(lostColors, foundColors);
  if (sharedColors.length > 0) {
    score += 20;
    reasons.push(`Color match (${sharedColors.slice(0, 3).join(", ")})`);
  }

  // 3. Location proximity (up to 20 pts)
  const lostLoc = tokenize(lostItem.location);
  const foundLoc = tokenize(foundItem.location);
  const sharedLocations = computeTokenOverlap(lostLoc, foundLoc);
  if (sharedLocations.length > 0) {
    score += 20;
    reasons.push(`Similar location (${sharedLocations.slice(0, 3).join(", ")})`);
  }

  // 4. Text / brand / characteristic similarity (up to 25 pts)
  const lostBrand = tokenize(lostItem.brand ?? "");
  const foundBrand = tokenize(foundItem.brand ?? "");
  const sharedBrands = computeTokenOverlap(lostBrand, foundBrand);
  if (sharedBrands.length > 0) {
    score += 10;
    reasons.push(`Matching brand (${sharedBrands.join(", ")})`);
  }

  const lostWords = tokenize(
    [
      lostItem.itemName,
      lostItem.brand ?? "",
      lostItem.description,
      lostItem.aiSummary ?? "",
      ...(lostItem.aiCharacteristics ?? [])
    ].join(" ")
  );
  const foundWords = tokenize(
    [
      foundItem.itemName,
      foundItem.brand ?? "",
      foundItem.description,
      foundItem.aiSummary ?? "",
      ...(foundItem.aiCharacteristics ?? [])
    ].join(" ")
  );
  const sharedWords = computeTokenOverlap(lostWords, foundWords);
  if (sharedWords.length > 0) {
    const textPoints = Math.min(25, sharedWords.length * 7);
    score += textPoints;
    reasons.push(`Shared keywords (${sharedWords.slice(0, 4).join(", ")})`);
  }

  // 5. Timestamp plausibility (found should generally occur on/after lost, or within +/-24h skew)
  const diffHours = (foundItem.timestampMs - lostItem.timestampMs) / (1000 * 60 * 60);
  if (diffHours >= -24 && diffHours <= 24 * 14) {
    score += 10;
    reasons.push("Timestamps are chronologically consistent");
  } else if (diffHours < -24 * 7) {
    score -= 15;
  }

  if (reasons.length === 0) {
    reasons.push("Low direct attribute overlap in initial comparison");
  }

  return {
    score: clampScore(score),
    reasons
  };
}

export function rankTopCandidates(
  sourceItem: ItemRecord,
  oppositeItems: ItemRecord[],
  maxCandidates = 5,
  minPreFilterScore = 20
): Array<{ item: ItemRecord; heuristic: HeuristicResult }> {
  return oppositeItems
    .filter(
      (candidate) =>
        candidate.itemId !== sourceItem.itemId &&
        candidate.userId !== sourceItem.userId &&
        (candidate.status === "open" || candidate.status === "under_review")
    )
    .map((candidate) => {
      const lostItem = sourceItem.reportType === "lost" ? sourceItem : candidate;
      const foundItem = sourceItem.reportType === "found" ? sourceItem : candidate;
      return {
        item: candidate,
        heuristic: scoreCandidateHeuristic(lostItem, foundItem)
      };
    })
    .filter((entry) => entry.heuristic.score >= minPreFilterScore)
    .sort((a, b) => b.heuristic.score - a.heuristic.score)
    .slice(0, maxCandidates);
}

export function buildFallbackMatchComparison(
  lostItem: ItemRecord,
  foundItem: ItemRecord,
  heuristic: HeuristicResult
): GeminiMatchComparison {
  return {
    matchScore: heuristic.score,
    matchReasons: [
      ...heuristic.reasons,
      "Scored via deterministic fallback heuristic because AI comparison was unavailable"
    ],
    verificationQuestions: [
      `Describe one distinguishing mark, sticker, damage, or internal item inside your ${lostItem.category.toLowerCase()} not listed publicly.`,
      `Approximately what time and specific spot near "${lostItem.location}" do you believe the item was misplaced?`,
      `What brand, edition, or unique accessory accompanies this ${foundItem.itemName}?`
    ],
    expectedTraitsSummary: "Manual administrator review required against confidential item notes.",
    uncertaintyNotes: "AI service fallback used; administrator verification required."
  };
}
