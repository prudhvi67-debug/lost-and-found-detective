import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import type { Storage } from "firebase-admin/storage";

type StorageBucket = ReturnType<Storage["bucket"]>;
import {
  AdminManageUserInputSchema,
  AdminReviewInputSchema,
  AdminUpdateItemInputSchema,
  RerunMatchingInputSchema,
  VerificationAnswer,
  VerificationQuestion,
  VerificationSubmissionInputSchema
} from "../types/domain.js";
import { recordActivityLog } from "../services/activityLogService.js";
import { GeminiDetectiveClient } from "../services/geminiService.js";
import {
  createDeduplicatedNotification,
  notifyAllAdmins
} from "../services/notificationService.js";
import { mapDocToItemRecord, processItemReport } from "./onItemCreated.js";

export interface CallableAuthContext {
  uid: string;
  token: Record<string, unknown>;
}

async function assertAdmin(db: Firestore, auth: CallableAuthContext | undefined): Promise<string> {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  if (auth.token.role === "admin") {
    return auth.uid;
  }
  const userSnap = await db.collection("USERS").doc(auth.uid).get();
  if (userSnap.exists && userSnap.data()?.role === "admin") {
    return auth.uid;
  }
  throw new HttpsError("permission-denied", "Administrator privileges are required.");
}

export async function handleSubmitOwnershipVerification(
  deps: { db: Firestore; gemini?: GeminiDetectiveClient | null },
  auth: CallableAuthContext | undefined,
  rawInput: unknown
): Promise<{ matchId: string; verificationStatus: "submitted_for_review" }> {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }

  const parsed = VerificationSubmissionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid verification answers.");
  }

  const { matchId, answers } = parsed.data;
  const matchRef = deps.db.collection("MATCHES").doc(matchId);
  const matchSnap = await matchRef.get();
  if (!matchSnap.exists) {
    throw new HttpsError("not-found", "Match record not found.");
  }

  const matchData = matchSnap.data()!;
  if (matchData.lostUserId !== auth.uid) {
    throw new HttpsError(
      "permission-denied",
      "Only the user who reported the lost item can submit ownership verification."
    );
  }

  if (matchData.verificationStatus === "approved" || matchData.verificationStatus === "rejected") {
    throw new HttpsError(
      "failed-precondition",
      "This match has already been finalized by an administrator."
    );
  }

  const questions = (matchData.verificationQuestions ?? []) as VerificationQuestion[];
  const questionMap = new Map(questions.map((q) => [q.id, q.prompt]));
  const formattedAnswers: VerificationAnswer[] = answers.map((a) => ({
    questionId: a.questionId,
    prompt: questionMap.get(a.questionId) ?? "Verification question",
    answer: a.answer
  }));

  const [lostItemSnap, foundItemSnap, matchSecretSnap, foundSecretSnap] = await Promise.all([
    deps.db.collection("ITEMS").doc(String(matchData.lostItemId)).get(),
    deps.db.collection("ITEMS").doc(String(matchData.foundItemId)).get(),
    deps.db.collection("MATCH_SECRETS").doc(matchId).get(),
    deps.db.collection("ITEM_SECRETS").doc(String(matchData.foundItemId)).get()
  ]);

  let advisory = {
    advisoryConfidence: "medium" as "high" | "medium" | "low",
    summary: "Manual administrator review required.",
    discrepancies: [] as string[]
  };

  if (deps.gemini && lostItemSnap.exists && foundItemSnap.exists) {
    try {
      advisory = await deps.gemini.assessVerificationAnswers({
        lostItem: mapDocToItemRecord(lostItemSnap.id, lostItemSnap.data() as Record<string, unknown>),
        foundItem: mapDocToItemRecord(foundItemSnap.id, foundItemSnap.data() as Record<string, unknown>),
        expectedTraitsSummary: String(matchSecretSnap.data()?.expectedTraitsSummary ?? ""),
        foundSecret: String(foundSecretSnap.data()?.confidentialDetails ?? ""),
        answers: formattedAnswers
      });
    } catch {
      // Safe fallback: administrator reviews answers directly
    }
  }

  await deps.db.collection("MATCH_SECRETS").doc(matchId).set(
    {
      matchId,
      claimantUserId: auth.uid,
      claimantAnswers: formattedAnswers,
      advisoryConfidence: advisory.advisoryConfidence,
      advisorySummary: advisory.summary,
      advisoryDiscrepancies: advisory.discrepancies,
      submittedAt: Timestamp.now()
    },
    { merge: true }
  );

  await matchRef.update({
    verificationStatus: "submitted_for_review",
    needsAdminReview: true,
    submittedAt: Timestamp.now()
  });

  await notifyAllAdmins(deps.db, {
    type: "verification_submitted",
    refId: `${matchId}_${auth.uid}`,
    matchId,
    itemId: String(matchData.foundItemId),
    title: "Ownership verification submitted for review",
    message: `A claimant submitted confidential verification answers for match ${matchId}. Admin approval is required before item recovery.`
  });

  return { matchId, verificationStatus: "submitted_for_review" };
}

export async function handleAdminReviewAndRecovery(
  deps: { db: Firestore },
  auth: CallableAuthContext | undefined,
  rawInput: unknown
): Promise<{ matchId: string; recoveryStatus: string }> {
  const adminUid = await assertAdmin(deps.db, auth);
  const parsed = AdminReviewInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid review request.");
  }

  const { matchId, decision, pickupLocation, adminNotes } = parsed.data;
  const matchRef = deps.db.collection("MATCHES").doc(matchId);
  const matchSnap = await matchRef.get();
  if (!matchSnap.exists) {
    throw new HttpsError("not-found", "Match record not found.");
  }

  const matchData = matchSnap.data()!;
  const lostItemId = String(matchData.lostItemId);
  const foundItemId = String(matchData.foundItemId);
  const lostUserId = String(matchData.lostUserId);
  const foundUserId = String(matchData.foundUserId);
  const recoveryRef = deps.db.collection("RECOVERY").doc(matchId);

  if (decision === "approve_recovery") {
    const batch = deps.db.batch();
    batch.update(matchRef, {
      verificationStatus: "approved",
      needsAdminReview: false,
      reviewedBy: adminUid,
      reviewedAt: Timestamp.now()
    });
    batch.set(
      recoveryRef,
      {
        recoveryId: matchId,
        matchId,
        lostItemId,
        foundItemId,
        lostUserId,
        foundUserId,
        approvedBy: adminUid,
        recoveryStatus: "approved_for_pickup",
        pickupLocation: pickupLocation ?? "Campus Lost & Found Desk (Main Security Office)",
        adminNotes: adminNotes ?? "",
        approvedAt: Timestamp.now(),
        recoveredAt: null
      },
      { merge: true }
    );
    batch.update(deps.db.collection("ITEMS").doc(lostItemId), { status: "matched" });
    batch.update(deps.db.collection("ITEMS").doc(foundItemId), { status: "matched" });
    await batch.commit();

    const desk = pickupLocation ?? "Campus Lost & Found Desk (Main Security Office)";
    await Promise.all([
      createDeduplicatedNotification(deps.db, {
        userId: lostUserId,
        type: "recovery_approved",
        refId: matchId,
        matchId,
        itemId: lostItemId,
        title: "Ownership approved — ready for pickup",
        message: `An administrator approved your ownership verification. Please collect your item at ${desk}.`
      }),
      createDeduplicatedNotification(deps.db, {
        userId: foundUserId,
        type: "recovery_approved",
        refId: matchId,
        matchId,
        itemId: foundItemId,
        title: "Found item handoff approved",
        message: `An administrator verified the claimant for your found item report. Coordinate handoff at ${desk}.`
      }),
      recordActivityLog(deps.db, {
        actorId: adminUid,
        actorRole: "admin",
        action: "approve_recovery",
        targetType: "match",
        targetId: matchId,
        summary: `Approved ownership recovery for ${matchId} at ${desk}.`
      })
    ]);

    return { matchId, recoveryStatus: "approved_for_pickup" };
  }

  if (decision === "mark_recovered") {
    const recoverySnap = await recoveryRef.get();
    if (!recoverySnap.exists || recoverySnap.data()?.recoveryStatus !== "approved_for_pickup") {
      throw new HttpsError(
        "failed-precondition",
        "Match must be approved for pickup before marking as recovered."
      );
    }

    const batch = deps.db.batch();
    batch.update(recoveryRef, {
      recoveryStatus: "recovered",
      recoveredAt: Timestamp.now(),
      completedBy: adminUid,
      adminNotes: adminNotes ?? recoverySnap.data()?.adminNotes ?? ""
    });
    batch.update(deps.db.collection("ITEMS").doc(lostItemId), { status: "recovered" });
    batch.update(deps.db.collection("ITEMS").doc(foundItemId), { status: "recovered" });
    await batch.commit();

    await Promise.all([
      createDeduplicatedNotification(deps.db, {
        userId: lostUserId,
        type: "item_recovered",
        refId: matchId,
        matchId,
        itemId: lostItemId,
        title: "Item marked as recovered",
        message: "Your lost item recovery is complete. Thank you for using The Lost & Found Detective."
      }),
      createDeduplicatedNotification(deps.db, {
        userId: foundUserId,
        type: "item_recovered",
        refId: matchId,
        matchId,
        itemId: foundItemId,
        title: "Found item recovered by owner",
        message: "The found item has been successfully returned to its verified owner."
      }),
      recordActivityLog(deps.db, {
        actorId: adminUid,
        actorRole: "admin",
        action: "mark_recovered",
        targetType: "recovery",
        targetId: matchId,
        summary: `Marked recovery ${matchId} as recovered.`
      })
    ]);

    return { matchId, recoveryStatus: "recovered" };
  }

  // reject_match
  const batch = deps.db.batch();
  batch.update(matchRef, {
    verificationStatus: "rejected",
    needsAdminReview: false,
    reviewedBy: adminUid,
    reviewedAt: Timestamp.now()
  });
  batch.set(
    recoveryRef,
    {
      recoveryId: matchId,
      matchId,
      lostItemId,
      foundItemId,
      lostUserId,
      foundUserId,
      approvedBy: adminUid,
      recoveryStatus: "cancelled",
      adminNotes: adminNotes ?? "Verification did not confirm ownership.",
      recoveredAt: null
    },
    { merge: true }
  );
  await batch.commit();

  await createDeduplicatedNotification(deps.db, {
    userId: lostUserId,
    type: "match_rejected",
    refId: matchId,
    matchId,
    itemId: lostItemId,
    title: "Match could not be verified",
    message: "An administrator determined this candidate match did not verify ownership. Your report remains open for future matches."
  });
  await recordActivityLog(deps.db, {
    actorId: adminUid,
    actorRole: "admin",
    action: "reject_match",
    targetType: "match",
    targetId: matchId,
    summary: `Rejected candidate match ${matchId}.`
  });

  return { matchId, recoveryStatus: "cancelled" };
}

export async function handleAdminUpdateItem(
  deps: { db: Firestore },
  auth: CallableAuthContext | undefined,
  rawInput: unknown
): Promise<{ itemId: string; updated: true }> {
  const adminUid = await assertAdmin(deps.db, auth);
  const parsed = AdminUpdateItemInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid item update.");
  }

  const { itemId, status, moderationFlag, moderationNote } = parsed.data;
  const itemRef = deps.db.collection("ITEMS").doc(itemId);
  const itemSnap = await itemRef.get();
  if (!itemSnap.exists) {
    throw new HttpsError("not-found", "Item report not found.");
  }

  const updates: Record<string, unknown> = { updatedAt: Timestamp.now() };
  if (status) updates.status = status;
  if (moderationFlag) updates.moderationFlag = moderationFlag;
  if (typeof moderationNote === "string") updates.moderationNote = moderationNote;

  await itemRef.update(updates);
  await recordActivityLog(deps.db, {
    actorId: adminUid,
    actorRole: "admin",
    action: "admin_update_item",
    targetType: "item",
    targetId: itemId,
    summary: `Updated report ${itemId} (status=${status ?? "unchanged"}, flag=${moderationFlag ?? "unchanged"}).`
  });

  return { itemId, updated: true };
}

export async function handleAdminManageUser(
  deps: { db: Firestore; authAdmin?: Auth },
  auth: CallableAuthContext | undefined,
  rawInput: unknown
): Promise<{ userId: string; updated: true }> {
  const adminUid = await assertAdmin(deps.db, auth);
  const parsed = AdminManageUserInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid user update.");
  }

  const { targetUserId, role, disabled } = parsed.data;
  if (targetUserId === adminUid && (role === "student" || disabled === true)) {
    throw new HttpsError("failed-precondition", "Administrators cannot demote or suspend themselves.");
  }

  const userRef = deps.db.collection("USERS").doc(targetUserId);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "User profile not found.");
  }

  const updates: Record<string, unknown> = {};
  if (role) updates.role = role;
  if (typeof disabled === "boolean") updates.disabled = disabled;
  if (Object.keys(updates).length > 0) {
    await userRef.update(updates);
  }

  if (deps.authAdmin) {
    if (role) {
      await deps.authAdmin.setCustomUserClaims(targetUserId, { role });
    }
    if (typeof disabled === "boolean") {
      await deps.authAdmin.updateUser(targetUserId, { disabled });
    }
  }

  await recordActivityLog(deps.db, {
    actorId: adminUid,
    actorRole: "admin",
    action: "admin_manage_user",
    targetType: "user",
    targetId: targetUserId,
    summary: `Updated user ${targetUserId} (role=${role ?? "unchanged"}, disabled=${disabled ?? "unchanged"}).`
  });

  return { userId: targetUserId, updated: true };
}

export async function handleRerunItemMatching(
  deps: { db: Firestore; bucket?: StorageBucket; gemini?: GeminiDetectiveClient | null },
  auth: CallableAuthContext | undefined,
  rawInput: unknown
): Promise<{ analyzed: boolean; matchesCreated: number; aiFallbackUsed: boolean }> {
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const parsed = RerunMatchingInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Valid itemId is required.");
  }

  const itemSnap = await deps.db.collection("ITEMS").doc(parsed.data.itemId).get();
  if (!itemSnap.exists) {
    throw new HttpsError("not-found", "Item report not found.");
  }
  const data = itemSnap.data()!;
  const isOwner = data.userId === auth.uid;
  if (!isOwner) {
    await assertAdmin(deps.db, auth);
  }

  return processItemReport(deps, itemSnap.id, data as Record<string, unknown>);
}
