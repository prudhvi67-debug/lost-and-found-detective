import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { GoogleGenAIDetectiveClient } from "./services/geminiService.js";
import { mapDocToItemRecord, processItemReport } from "./handlers/onItemCreated.js";
import { recordActivityLog } from "./services/activityLogService.js";
import { notifyAllAdmins } from "./services/notificationService.js";
import type { VerificationAnswer } from "./types/domain.js";

/**
 * Free-tier (Spark plan) local Gemini matching & verification worker.
 * Runs in Node using Firebase Admin SDK + GEMINI_API_KEY without requiring Firebase Storage
 * or Blaze-tier Cloud Functions deployment.
 */
initializeApp({ credential: applicationDefault() });

const db = getFirestore();
const apiKey = process.env.GEMINI_API_KEY || "";
const gemini = apiKey ? new GoogleGenAIDetectiveClient(apiKey) : null;

if (!gemini) {
  logger.warn("GEMINI_API_KEY not set — worker will use deterministic text matching fallback.");
} else {
  logger.info("Gemini Spark Worker initialized with gemini-4-hydrogen.");
}

const inFlightItems = new Set<string>();
const inFlightVerifications = new Set<string>();

db.collection("ITEMS")
  .where("aiStatus", "==", "pending")
  .onSnapshot(async (snapshot) => {
    for (const docSnap of snapshot.docs) {
      if (inFlightItems.has(docSnap.id)) continue;
      inFlightItems.add(docSnap.id);
      try {
        const res = await processItemReport(
          { db, gemini, logger },
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        await recordActivityLog(db, {
          actorId: "system",
          actorRole: "system",
          action: "spark_worker_processed_item",
          targetType: "item",
          targetId: docSnap.id,
          summary: `Processed item ${docSnap.id} (${res.matchesCreated} matches created, fallback=${res.aiFallbackUsed}).`
        });
      } catch (err) {
        logger.error("Failed processing item in Spark worker", {
          itemId: docSnap.id,
          error: err instanceof Error ? err.message : String(err)
        });
      } finally {
        inFlightItems.delete(docSnap.id);
      }
    }
  });

db.collection("VERIFICATION_SUBMISSIONS")
  .where("processed", "==", false)
  .onSnapshot(async (snapshot) => {
    for (const docSnap of snapshot.docs) {
      if (inFlightVerifications.has(docSnap.id)) continue;
      inFlightVerifications.add(docSnap.id);
      try {
        const sub = docSnap.data();
        const matchId = String(sub.matchId ?? docSnap.id);
        const matchSnap = await db.collection("MATCHES").doc(matchId).get();
        if (!matchSnap.exists) {
          await docSnap.ref.update({ processed: true });
          continue;
        }
        const matchData = matchSnap.data()!;
        const answers = (sub.answers ?? []) as VerificationAnswer[];
        const [lostItemSnap, foundItemSnap, matchSecretSnap, foundSecretSnap] = await Promise.all([
          db.collection("ITEMS").doc(String(matchData.lostItemId)).get(),
          db.collection("ITEMS").doc(String(matchData.foundItemId)).get(),
          db.collection("MATCH_SECRETS").doc(matchId).get(),
          db.collection("ITEM_SECRETS").doc(String(matchData.foundItemId)).get()
        ]);

        let advisory = {
          advisoryConfidence: "medium" as "high" | "medium" | "low",
          summary: "Manual administrator review required.",
          discrepancies: [] as string[]
        };

        if (gemini && lostItemSnap.exists && foundItemSnap.exists) {
          try {
            advisory = await gemini.assessVerificationAnswers({
              lostItem: mapDocToItemRecord(lostItemSnap.id, lostItemSnap.data() as Record<string, unknown>),
              foundItem: mapDocToItemRecord(foundItemSnap.id, foundItemSnap.data() as Record<string, unknown>),
              expectedTraitsSummary: String(matchSecretSnap.data()?.expectedTraitsSummary ?? ""),
              foundSecret: String(foundSecretSnap.data()?.confidentialDetails ?? ""),
              answers
            });
          } catch {
            // Safe fallback
          }
        }

        await db.collection("MATCH_SECRETS").doc(matchId).set(
          {
            matchId,
            claimantUserId: String(sub.claimantUserId ?? ""),
            claimantAnswers: answers,
            advisoryConfidence: advisory.advisoryConfidence,
            advisorySummary: advisory.summary,
            advisoryDiscrepancies: advisory.discrepancies,
            submittedAt: Timestamp.now()
          },
          { merge: true }
        );

        await db.collection("MATCHES").doc(matchId).update({
          verificationStatus: "submitted_for_review",
          needsAdminReview: true,
          submittedAt: Timestamp.now()
        });

        await notifyAllAdmins(db, {
          type: "verification_submitted",
          refId: `${matchId}_${String(sub.claimantUserId ?? "")}`,
          matchId,
          itemId: String(matchData.foundItemId),
          title: "Ownership verification submitted for review",
          message: `A claimant submitted confidential verification answers for match ${matchId}. Admin approval is required before item recovery.`
        });

        await docSnap.ref.update({ processed: true });
      } catch (err) {
        logger.error("Failed processing verification submission in Spark worker", {
          submissionId: docSnap.id,
          error: err instanceof Error ? err.message : String(err)
        });
      } finally {
        inFlightVerifications.delete(docSnap.id);
      }
    }
  });
