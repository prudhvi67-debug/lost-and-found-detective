import type { Firestore } from "firebase-admin/firestore";
import { Timestamp } from "firebase-admin/firestore";
import type { Storage } from "firebase-admin/storage";

type StorageBucket = ReturnType<Storage["bucket"]>;
import {
  AiStatus,
  GeminiMatchComparison,
  ITEM_CATEGORIES,
  ItemCategory,
  ItemRecord,
  POTENTIAL_MATCH_DISCLAIMER,
  VerificationQuestion
} from "../types/domain.js";
import {
  buildDeterministicMatchId,
  normalizeStringArray,
  redactSensitiveText
} from "../utils/sanitization.js";
import { GeminiDetectiveClient, ImageInputPayload } from "../services/geminiService.js";
import {
  buildFallbackMatchComparison,
  rankTopCandidates
} from "../services/matchingHeuristics.js";
import {
  createDeduplicatedNotification,
  notifyAllAdmins
} from "../services/notificationService.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MATCH_SCORE_THRESHOLD = 55;
const UNCERTAIN_UPPER_THRESHOLD = 74;

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface ProcessItemDependencies {
  db: Firestore;
  bucket?: StorageBucket;
  gemini?: GeminiDetectiveClient | null;
  logger?: {
    info: (msg: string, meta?: Record<string, unknown>) => void;
    warn: (msg: string, meta?: Record<string, unknown>) => void;
    error: (msg: string, meta?: Record<string, unknown>) => void;
  };
}

function toMillis(value: unknown): number {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  return Date.now();
}

export function mapDocToItemRecord(docId: string, data: Record<string, unknown>): ItemRecord {
  const rawCategory = String(data.category ?? "Other");
  const category = (ITEM_CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as ItemCategory)
    : "Other";

  return {
    itemId: String(data.itemId ?? docId),
    reportType: data.reportType === "found" ? "found" : "lost",
    itemName: String(data.itemName ?? "Unnamed item"),
    description: String(data.description ?? ""),
    brand: typeof data.brand === "string" && data.brand.trim() ? data.brand.trim() : null,
    imageUrl: typeof data.imageUrl === "string" ? data.imageUrl : null,
    imagePath: typeof data.imagePath === "string" ? data.imagePath : null,
    category,
    color: String(data.color ?? "Unknown"),
    location: String(data.location ?? "Campus"),
    timestampMs: toMillis(data.timestamp),
    userId: String(data.userId ?? ""),
    status: (data.status as ItemRecord["status"]) ?? "open",
    aiStatus: (data.aiStatus as AiStatus) ?? "pending",
    aiCategory: data.aiCategory as ItemCategory | undefined,
    aiColors: Array.isArray(data.aiColors) ? (data.aiColors as string[]) : undefined,
    aiSummary: typeof data.aiSummary === "string" ? data.aiSummary : undefined,
    aiCharacteristics: Array.isArray(data.aiCharacteristics)
      ? (data.aiCharacteristics as string[])
      : undefined,
    createdAtMs: toMillis(data.createdAt)
  };
}

export async function downloadStorageImage(
  bucket: StorageBucket | undefined,
  imagePath: string | null,
  logger?: ProcessItemDependencies["logger"]
): Promise<ImageInputPayload | undefined> {
  if (!bucket || !imagePath) return undefined;
  try {
    const file = bucket.file(imagePath);
    const [metadata] = await file.getMetadata();
    const size = Number(metadata.size ?? 0);
    const contentType = String(metadata.contentType ?? "");
    if (!ALLOWED_MIME_TYPES.has(contentType) || size <= 0 || size > MAX_IMAGE_BYTES) {
      logger?.warn("Skipping image outside allowed MIME/size constraints", {
        imagePath,
        size,
        contentType
      });
      return undefined;
    }
    const [buffer] = await file.download();
    return {
      base64: buffer.toString("base64"),
      mimeType: contentType as ImageInputPayload["mimeType"]
    };
  } catch (err) {
    logger?.warn("Unable to download image from Storage", {
      imagePath,
      error: err instanceof Error ? err.message : String(err)
    });
    return undefined;
  }
}

export async function processItemReport(
  deps: ProcessItemDependencies,
  itemId: string,
  rawItemData: Record<string, unknown>
): Promise<{ analyzed: boolean; matchesCreated: number; aiFallbackUsed: boolean }> {
  const { db, bucket, gemini, logger } = deps;
  let sourceItem = mapDocToItemRecord(itemId, rawItemData);

  if (sourceItem.status === "closed" || sourceItem.status === "recovered") {
    return { analyzed: false, matchesCreated: 0, aiFallbackUsed: false };
  }

  // 1. Fetch private details
  const sourceSecretSnap = await db.collection("ITEM_SECRETS").doc(itemId).get();
  const sourceSecret = sourceSecretSnap.exists
    ? String(sourceSecretSnap.data()?.confidentialDetails ?? "")
    : "";

  // 2. Download image if attached
  const sourceImage = await downloadStorageImage(bucket, sourceItem.imagePath, logger);

  // 3. Run Gemini multimodal / structured analysis with safe fallback
  let aiFallbackUsed = false;
  if (gemini) {
    try {
      const analysis = await gemini.analyzeItemReport({
        itemName: sourceItem.itemName,
        reportType: sourceItem.reportType,
        userCategory: sourceItem.category,
        userBrand: sourceItem.brand ?? undefined,
        userColor: sourceItem.color,
        userDescription: sourceItem.description,
        confidentialDetails: sourceSecret,
        image: sourceImage
      });

      const sanitizedColors = normalizeStringArray(analysis.colors, 5);
      const sanitizedCharacteristics = normalizeStringArray(analysis.visibleCharacteristics, 8);
      const sanitizedSummary = redactSensitiveText(analysis.publicSummary);

      await db.collection("ITEMS").doc(itemId).update({
        aiStatus: "completed",
        aiCategory: analysis.category,
        aiColors: sanitizedColors,
        aiCharacteristics: sanitizedCharacteristics,
        aiSummary: sanitizedSummary,
        updatedAt: Timestamp.now()
      });

      if (analysis.privateVerificationClues.length > 0) {
        await db.collection("ITEM_SECRETS").doc(itemId).set(
          {
            itemId,
            userId: sourceItem.userId,
            confidentialDetails: sourceSecret,
            aiPrivateClues: analysis.privateVerificationClues
          },
          { merge: true }
        );
      }

      sourceItem = {
        ...sourceItem,
        aiStatus: "completed",
        aiCategory: analysis.category,
        aiColors: sanitizedColors,
        aiCharacteristics: sanitizedCharacteristics,
        aiSummary: sanitizedSummary
      };
    } catch (err) {
      aiFallbackUsed = true;
      logger?.warn("Gemini item analysis failed; falling back to heuristic metadata", {
        itemId,
        error: err instanceof Error ? err.message : String(err)
      });
      await db.collection("ITEMS").doc(itemId).update({
        aiStatus: "fallback",
        aiSummary: redactSensitiveText(sourceItem.description.slice(0, 220)),
        updatedAt: Timestamp.now()
      });
    }
  } else {
    aiFallbackUsed = true;
    await db.collection("ITEMS").doc(itemId).update({
      aiStatus: "fallback",
      aiSummary: redactSensitiveText(sourceItem.description.slice(0, 220)),
      updatedAt: Timestamp.now()
    });
  }

  // 4. Query opposite-type candidate reports (bounded query for efficiency)
  const oppositeType = sourceItem.reportType === "lost" ? "found" : "lost";
  const candidatesSnap = await db
    .collection("ITEMS")
    .where("reportType", "==", oppositeType)
    .where("status", "in", ["open", "under_review"])
    .orderBy("createdAt", "desc")
    .limit(30)
    .get();

  const oppositeItems = candidatesSnap.docs.map((doc) =>
    mapDocToItemRecord(doc.id, doc.data() as Record<string, unknown>)
  );

  // 5. Heuristic pre-filtering to prevent unnecessary Gemini calls
  const topCandidates = rankTopCandidates(sourceItem, oppositeItems, 5, 20);
  let matchesCreated = 0;

  for (const { item: candidate, heuristic } of topCandidates) {
    const lostItem = sourceItem.reportType === "lost" ? sourceItem : candidate;
    const foundItem = sourceItem.reportType === "found" ? sourceItem : candidate;

    const matchId = buildDeterministicMatchId(lostItem.itemId, foundItem.itemId);
    const existingMatch = await db.collection("MATCHES").doc(matchId).get();
    if (existingMatch.exists) {
      const existingStatus = existingMatch.data()?.verificationStatus;
      if (existingStatus === "approved" || existingStatus === "rejected") {
        continue;
      }
    }

    const [lostSecretSnap, foundSecretSnap] = await Promise.all([
      db.collection("ITEM_SECRETS").doc(lostItem.itemId).get(),
      db.collection("ITEM_SECRETS").doc(foundItem.itemId).get()
    ]);

    const lostSecret = lostSecretSnap.exists
      ? [
          String(lostSecretSnap.data()?.confidentialDetails ?? ""),
          ...(Array.isArray(lostSecretSnap.data()?.aiPrivateClues)
            ? (lostSecretSnap.data()?.aiPrivateClues as string[])
            : [])
        ]
          .filter(Boolean)
          .join("; ")
      : "";

    const foundSecret = foundSecretSnap.exists
      ? [
          String(foundSecretSnap.data()?.confidentialDetails ?? ""),
          ...(Array.isArray(foundSecretSnap.data()?.aiPrivateClues)
            ? (foundSecretSnap.data()?.aiPrivateClues as string[])
            : [])
        ]
          .filter(Boolean)
          .join("; ")
      : "";

    const lostImage =
      sourceItem.itemId === lostItem.itemId
        ? sourceImage
        : await downloadStorageImage(bucket, lostItem.imagePath, logger);
    const foundImage =
      sourceItem.itemId === foundItem.itemId
        ? sourceImage
        : await downloadStorageImage(bucket, foundItem.imagePath, logger);

    let comparison: GeminiMatchComparison;
    let comparisonFallback = false;

    if (gemini) {
      try {
        comparison = await gemini.compareItemsForMatch({
          lostItem,
          lostSecret,
          foundItem,
          foundSecret,
          lostImage,
          foundImage
        });
      } catch (err) {
        comparisonFallback = true;
        aiFallbackUsed = true;
        logger?.warn("Gemini comparison failed; using fallback heuristic", {
          matchId,
          error: err instanceof Error ? err.message : String(err)
        });
        comparison = buildFallbackMatchComparison(lostItem, foundItem, heuristic);
      }
    } else {
      comparisonFallback = true;
      aiFallbackUsed = true;
      comparison = buildFallbackMatchComparison(lostItem, foundItem, heuristic);
    }

    if (comparison.matchScore < MATCH_SCORE_THRESHOLD) {
      continue;
    }

    const needsAdminReview =
      comparisonFallback || comparison.matchScore <= UNCERTAIN_UPPER_THRESHOLD;

    const verificationQuestions: VerificationQuestion[] = comparison.verificationQuestions.map(
      (prompt, index) => ({
        id: `q_${index + 1}`,
        prompt: redactSensitiveText(prompt)
      })
    );

    await db
      .collection("MATCHES")
      .doc(matchId)
      .set(
        {
          matchId,
          lostItemId: lostItem.itemId,
          foundItemId: foundItem.itemId,
          lostUserId: lostItem.userId,
          foundUserId: foundItem.userId,
          matchScore: comparison.matchScore,
          matchReasons: normalizeStringArray(comparison.matchReasons, 6),
          verificationStatus: "pending_verification",
          verificationQuestions,
          aiFallback: comparisonFallback,
          needsAdminReview,
          disclaimer: POTENTIAL_MATCH_DISCLAIMER,
          createdAt: Timestamp.now()
        },
        { merge: true }
      );

    await db.collection("MATCH_SECRETS").doc(matchId).set(
      {
        matchId,
        expectedTraitsSummary: comparison.expectedTraitsSummary,
        uncertaintyNotes: comparison.uncertaintyNotes,
        updatedAt: Timestamp.now()
      },
      { merge: true }
    );

    matchesCreated += 1;

    await createDeduplicatedNotification(db, {
      userId: lostItem.userId,
      type: "potential_match",
      refId: matchId,
      matchId,
      itemId: lostItem.itemId,
      title: `Potential match found (${comparison.matchScore}% similarity)`,
      message: `A found "${foundItem.itemName}" report may match your lost item. Complete confidential ownership verification to proceed.`
    });

    if (needsAdminReview) {
      await notifyAllAdmins(db, {
        type: "admin_uncertain_match",
        refId: matchId,
        matchId,
        itemId: foundItem.itemId,
        title: `Uncertain match queued for review (${comparison.matchScore}%)`,
        message: `Match between "${lostItem.itemName}" and "${foundItem.itemName}" requires administrator oversight.`
      });
    }
  }

  return { analyzed: true, matchesCreated, aiFallbackUsed };
}
