import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import {
  getFirebaseClients,
  isCloudFunctionsEnabled,
  isImageStorageEnabled
} from "../lib/firebase";
import {
  ActivityLogEntry,
  AppNotification,
  ItemCategory,
  ItemReport,
  ItemStatus,
  MatchCandidate,
  MatchSecretAdminView,
  ModerationFlag,
  POTENTIAL_MATCH_DISCLAIMER,
  RecoveryRecord,
  ReportType,
  UserProfile,
  UserRole,
  validateImageFile
} from "../types/models";

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === "number") return value;
  return Date.now();
}

function mapItemDoc(id: string, data: Record<string, unknown>): ItemReport {
  return {
    itemId: String(data.itemId ?? id),
    reportType: data.reportType === "found" ? "found" : "lost",
    itemName: String(data.itemName ?? "Unnamed Item"),
    description: String(data.description ?? ""),
    brand: typeof data.brand === "string" && data.brand.trim() ? data.brand.trim() : null,
    imageUrl: typeof data.imageUrl === "string" ? data.imageUrl : null,
    imagePath: typeof data.imagePath === "string" ? data.imagePath : null,
    category: (data.category as ItemCategory) ?? "Other",
    color: String(data.color ?? "Unknown"),
    location: String(data.location ?? "Campus"),
    timestampMs: toMillis(data.timestamp),
    userId: String(data.userId ?? ""),
    status: (data.status as ItemStatus) ?? "open",
    aiStatus: (data.aiStatus as ItemReport["aiStatus"]) ?? "pending",
    aiCategory: data.aiCategory as ItemCategory | undefined,
    aiColors: Array.isArray(data.aiColors) ? (data.aiColors as string[]) : undefined,
    aiSummary: typeof data.aiSummary === "string" ? data.aiSummary : undefined,
    aiCharacteristics: Array.isArray(data.aiCharacteristics)
      ? (data.aiCharacteristics as string[])
      : undefined,
    moderationFlag: (data.moderationFlag as ModerationFlag) ?? "none",
    moderationNote: typeof data.moderationNote === "string" ? data.moderationNote : "",
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: data.updatedAt ? toMillis(data.updatedAt) : toMillis(data.createdAt)
  };
}

function mapMatchDoc(id: string, data: Record<string, unknown>): MatchCandidate {
  return {
    matchId: String(data.matchId ?? id),
    lostItemId: String(data.lostItemId ?? ""),
    foundItemId: String(data.foundItemId ?? ""),
    lostUserId: String(data.lostUserId ?? ""),
    foundUserId: String(data.foundUserId ?? ""),
    matchScore: Number(data.matchScore ?? 0),
    matchReasons: Array.isArray(data.matchReasons) ? (data.matchReasons as string[]) : [],
    verificationStatus:
      (data.verificationStatus as MatchCandidate["verificationStatus"]) ?? "pending_verification",
    verificationQuestions: Array.isArray(data.verificationQuestions)
      ? (data.verificationQuestions as MatchCandidate["verificationQuestions"])
      : [],
    aiFallback: Boolean(data.aiFallback),
    needsAdminReview: Boolean(data.needsAdminReview),
    disclaimer: String(data.disclaimer ?? POTENTIAL_MATCH_DISCLAIMER),
    createdAtMs: toMillis(data.createdAt)
  };
}

function mapRecoveryDoc(id: string, data: Record<string, unknown>): RecoveryRecord {
  return {
    recoveryId: String(data.recoveryId ?? id),
    matchId: String(data.matchId ?? id),
    lostItemId: String(data.lostItemId ?? ""),
    foundItemId: String(data.foundItemId ?? ""),
    lostUserId: String(data.lostUserId ?? ""),
    foundUserId: String(data.foundUserId ?? ""),
    approvedBy: String(data.approvedBy ?? ""),
    recoveryStatus: (data.recoveryStatus as RecoveryRecord["recoveryStatus"]) ?? "approved_for_pickup",
    pickupLocation: String(data.pickupLocation ?? "Main Campus Desk"),
    adminNotes: String(data.adminNotes ?? ""),
    approvedAtMs: toMillis(data.approvedAt),
    recoveredAtMs: data.recoveredAt ? toMillis(data.recoveredAt) : null
  };
}

function mapNotificationDoc(id: string, data: Record<string, unknown>): AppNotification {
  return {
    notificationId: String(data.notificationId ?? id),
    userId: String(data.userId ?? ""),
    type: String(data.type ?? "info"),
    matchId: typeof data.matchId === "string" ? data.matchId : null,
    itemId: typeof data.itemId === "string" ? data.itemId : null,
    title: String(data.title ?? "Update"),
    message: String(data.message ?? ""),
    read: Boolean(data.read),
    createdAtMs: toMillis(data.createdAt)
  };
}

function mapUserDoc(id: string, data: Record<string, unknown>): UserProfile {
  return {
    userId: String(data.userId ?? id),
    name: String(data.name ?? "Campus User"),
    email: String(data.email ?? ""),
    role: data.role === "admin" ? "admin" : "student",
    disabled: Boolean(data.disabled),
    createdAtMs: toMillis(data.createdAt)
  };
}

function mapActivityDoc(id: string, data: Record<string, unknown>): ActivityLogEntry {
  return {
    logId: String(data.logId ?? id),
    actorId: String(data.actorId ?? "system"),
    actorRole: (data.actorRole as ActivityLogEntry["actorRole"]) ?? "system",
    action: String(data.action ?? "event"),
    targetType: (data.targetType as ActivityLogEntry["targetType"]) ?? "item",
    targetId: String(data.targetId ?? ""),
    summary: String(data.summary ?? ""),
    createdAtMs: toMillis(data.createdAt)
  };
}

export async function createItemReport(params: {
  userId: string;
  reportType: ReportType;
  itemName: string;
  category: ItemCategory;
  brand?: string;
  color: string;
  location: string;
  dateTimeLocal: string;
  description: string;
  confidentialDetails: string;
  imageFile: File | null;
}): Promise<string> {
  if (isImageStorageEnabled && params.imageFile) {
    const imageValidationError = validateImageFile(params.imageFile);
    if (imageValidationError) {
      throw new Error(imageValidationError);
    }
  }

  const { db, storage } = getFirebaseClients();
  const itemRef = doc(collection(db, "ITEMS"));
  const itemId = itemRef.id;

  let imageUrl: string | null = null;
  let imagePath: string | null = null;

  // Storage uploads execute only when Firebase Storage billing flag is explicitly enabled.
  if (isImageStorageEnabled && storage && params.imageFile) {
    const safeName = params.imageFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
    imagePath = `items/${params.userId}/${itemId}/${safeName || "photo.jpg"}`;
    const storageRef = ref(storage, imagePath);
    await uploadBytes(storageRef, params.imageFile, {
      contentType: params.imageFile.type
    });
    imageUrl = await getDownloadURL(storageRef);
  }

  const parsedDate = new Date(params.dateTimeLocal);
  const eventTimestamp = Number.isNaN(parsedDate.getTime())
    ? Timestamp.now()
    : Timestamp.fromDate(parsedDate);

  const batch = writeBatch(db);
  batch.set(itemRef, {
    itemId,
    reportType: params.reportType,
    itemName: params.itemName.trim(),
    description: params.description.trim(),
    brand: params.brand?.trim() ? params.brand.trim() : null,
    imageUrl,
    imagePath,
    category: params.category,
    color: params.color.trim(),
    location: params.location.trim(),
    timestamp: eventTimestamp,
    userId: params.userId,
    status: "open",
    aiStatus: "pending",
    moderationFlag: "none",
    moderationNote: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  batch.set(doc(db, "ITEM_SECRETS", itemId), {
    itemId,
    userId: params.userId,
    confidentialDetails: params.confidentialDetails.trim(),
    createdAt: serverTimestamp()
  });

  await batch.commit();
  return itemId;
}

export function subscribeBrowseItems(
  onData: (items: ItemReport[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(collection(db, "ITEMS"), orderBy("createdAt", "desc"), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapItemDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError(err)
  );
}

export function subscribeUserItems(
  userId: string,
  onData: (items: ItemReport[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(
    collection(db, "ITEMS"),
    where("userId", "==", userId),
    orderBy("createdAt", "desc"),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapItemDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError(err)
  );
}

export async function updateOwnItemStatus(itemId: string, status: "open" | "closed"): Promise<void> {
  const { db } = getFirebaseClients();
  await updateDoc(doc(db, "ITEMS", itemId), { status, updatedAt: serverTimestamp() });
}

export async function deleteOwnItemReport(itemId: string): Promise<void> {
  const { db } = getFirebaseClients();
  await Promise.all([
    deleteDoc(doc(db, "ITEMS", itemId)),
    deleteDoc(doc(db, "ITEM_SECRETS", itemId))
  ]);
}

export function subscribeUserMatches(
  userId: string,
  onData: (matches: MatchCandidate[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const lostMap = new Map<string, MatchCandidate>();
  const foundMap = new Map<string, MatchCandidate>();

  const emit = () => {
    const merged = new Map<string, MatchCandidate>([...lostMap, ...foundMap]);
    const list = Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(list);
  };

  const qLost = query(
    collection(db, "MATCHES"),
    where("lostUserId", "==", userId),
    orderBy("createdAt", "desc"),
    limit(40)
  );
  const qFound = query(
    collection(db, "MATCHES"),
    where("foundUserId", "==", userId),
    orderBy("createdAt", "desc"),
    limit(40)
  );

  const unsub1 = onSnapshot(
    qLost,
    (snap) => {
      lostMap.clear();
      snap.docs.forEach((d) => lostMap.set(d.id, mapMatchDoc(d.id, d.data() as Record<string, unknown>)));
      emit();
    },
    (err) => onError(err)
  );

  const unsub2 = onSnapshot(
    qFound,
    (snap) => {
      foundMap.clear();
      snap.docs.forEach((d) => foundMap.set(d.id, mapMatchDoc(d.id, d.data() as Record<string, unknown>)));
      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export function subscribeUserRecoveries(
  userId: string,
  onData: (records: RecoveryRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const lostMap = new Map<string, RecoveryRecord>();
  const foundMap = new Map<string, RecoveryRecord>();

  const emit = () => {
    const merged = new Map<string, RecoveryRecord>([...lostMap, ...foundMap]);
    onData(Array.from(merged.values()).sort((a, b) => b.approvedAtMs - a.approvedAtMs));
  };

  const qLost = query(
    collection(db, "RECOVERY"),
    where("lostUserId", "==", userId),
    orderBy("approvedAt", "desc"),
    limit(30)
  );
  const qFound = query(
    collection(db, "RECOVERY"),
    where("foundUserId", "==", userId),
    orderBy("approvedAt", "desc"),
    limit(30)
  );

  const unsub1 = onSnapshot(
    qLost,
    (snap) => {
      lostMap.clear();
      snap.docs.forEach((d) =>
        lostMap.set(d.id, mapRecoveryDoc(d.id, d.data() as Record<string, unknown>))
      );
      emit();
    },
    (err) => onError(err)
  );

  const unsub2 = onSnapshot(
    qFound,
    (snap) => {
      foundMap.clear();
      snap.docs.forEach((d) =>
        foundMap.set(d.id, mapRecoveryDoc(d.id, d.data() as Record<string, unknown>))
      );
      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export async function fetchItemById(itemId: string): Promise<ItemReport | null> {
  const { db } = getFirebaseClients();
  const snap = await getDoc(doc(db, "ITEMS", itemId));
  if (!snap.exists()) return null;
  return mapItemDoc(snap.id, snap.data() as Record<string, unknown>);
}

export async function fetchMatchById(matchId: string): Promise<MatchCandidate | null> {
  const { db } = getFirebaseClients();
  const snap = await getDoc(doc(db, "MATCHES", matchId));
  if (!snap.exists()) return null;
  return mapMatchDoc(snap.id, snap.data() as Record<string, unknown>);
}

export async function fetchRecoveryByMatchId(matchId: string): Promise<RecoveryRecord | null> {
  const { db } = getFirebaseClients();
  const snap = await getDoc(doc(db, "RECOVERY", matchId));
  if (!snap.exists()) return null;
  return mapRecoveryDoc(snap.id, snap.data() as Record<string, unknown>);
}

export function subscribeUserNotifications(
  userId: string,
  onData: (notifications: AppNotification[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(
    collection(db, "NOTIFICATIONS"),
    where("userId", "==", userId),
    orderBy("createdAt", "desc"),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapNotificationDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError(err)
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { db } = getFirebaseClients();
  await updateDoc(doc(db, "NOTIFICATIONS", notificationId), { read: true });
}

export async function markAllNotificationsRead(notifications: AppNotification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;
  const { db } = getFirebaseClients();
  const batch = writeBatch(db);
  for (const n of unread) {
    batch.update(doc(db, "NOTIFICATIONS", n.notificationId), { read: true });
  }
  await batch.commit();
}

export async function submitOwnershipVerification(
  matchId: string,
  answers: Array<{ questionId: string; answer: string }>,
  claimantUserId?: string
): Promise<{ matchId: string; verificationStatus: string }> {
  if (isCloudFunctionsEnabled) {
    const { functions } = getFirebaseClients();
    if (functions) {
      const fn = httpsCallable<
        { matchId: string; answers: Array<{ questionId: string; answer: string }> },
        { matchId: string; verificationStatus: string }
      >(functions, "submitOwnershipVerification");
      const res = await fn({ matchId, answers });
      return res.data;
    }
  }

  // Free Spark-tier Firestore path (picked up by worker or reviewed directly by Admin)
  const { auth, db } = getFirebaseClients();
  const uid = claimantUserId ?? auth.currentUser?.uid;
  if (!uid) throw new Error("You must be signed in to submit ownership verification.");

  await setDoc(doc(db, "VERIFICATION_SUBMISSIONS", matchId), {
    matchId,
    claimantUserId: uid,
    answers,
    processed: false,
    createdAt: serverTimestamp()
  });

  return { matchId, verificationStatus: "submitted_for_review" };
}

export async function rerunItemMatching(
  itemId: string
): Promise<{ analyzed: boolean; matchesCreated: number; aiFallbackUsed: boolean }> {
  if (isCloudFunctionsEnabled) {
    const { functions } = getFirebaseClients();
    if (functions) {
      const fn = httpsCallable<
        { itemId: string },
        { analyzed: boolean; matchesCreated: number; aiFallbackUsed: boolean }
      >(functions, "rerunItemMatching");
      const res = await fn({ itemId });
      return res.data;
    }
  }

  // Spark-tier fallback: mark pending so local Gemini worker re-evaluates
  const { db } = getFirebaseClients();
  await updateDoc(doc(db, "ITEMS", itemId), {
    aiStatus: "pending",
    updatedAt: serverTimestamp()
  });
  return { analyzed: false, matchesCreated: 0, aiFallbackUsed: false };
}

export function subscribeAdminItems(
  onData: (items: ItemReport[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(collection(db, "ITEMS"), orderBy("createdAt", "desc"), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapItemDoc(d.id, d.data() as Record<string, unknown>))),
    (err) => onError(err)
  );
}

export function subscribeAdminUsers(
  onData: (users: UserProfile[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(collection(db, "USERS"), orderBy("createdAt", "desc"), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))),
    (err) => onError(err)
  );
}

export function subscribeAdminActivityLogs(
  onData: (logs: ActivityLogEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(collection(db, "ACTIVITY_LOGS"), orderBy("createdAt", "desc"), limit(60));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapActivityDoc(d.id, d.data() as Record<string, unknown>))),
    (err) => onError(err)
  );
}

export function subscribeAdminMatches(
  onData: (matches: MatchCandidate[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(collection(db, "MATCHES"), orderBy("createdAt", "desc"), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapMatchDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError(err)
  );
}

export function subscribeAdminRecoveries(
  onData: (records: RecoveryRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseClients();
  const q = query(collection(db, "RECOVERY"), orderBy("approvedAt", "desc"), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapRecoveryDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError(err)
  );
}

export async function fetchAdminMatchContext(match: MatchCandidate): Promise<{
  lostItem: ItemReport | null;
  foundItem: ItemReport | null;
  lostSecret: string;
  foundSecret: string;
  matchSecret: MatchSecretAdminView | null;
  recovery: RecoveryRecord | null;
}> {
  const { db } = getFirebaseClients();
  const [lostItem, foundItem, lostSecretSnap, foundSecretSnap, matchSecretSnap, submissionSnap, recovery] =
    await Promise.all([
      fetchItemById(match.lostItemId),
      fetchItemById(match.foundItemId),
      getDoc(doc(db, "ITEM_SECRETS", match.lostItemId)),
      getDoc(doc(db, "ITEM_SECRETS", match.foundItemId)),
      getDoc(doc(db, "MATCH_SECRETS", match.matchId)),
      getDoc(doc(db, "VERIFICATION_SUBMISSIONS", match.matchId)).catch(() => null),
      fetchRecoveryByMatchId(match.matchId)
    ]);

  const matchSecretData = matchSecretSnap.exists() ? matchSecretSnap.data() : null;
  const rawSubAnswers = submissionSnap?.exists()
    ? (submissionSnap.data()?.answers as Array<{ questionId: string; answer: string }> | undefined)
    : undefined;

  const fallbackSubmissionAnswers = rawSubAnswers?.map((a) => ({
    questionId: a.questionId,
    prompt:
      match.verificationQuestions.find((q) => q.id === a.questionId)?.prompt ?? "Verification question",
    answer: a.answer
  }));

  const claimantAnswers = Array.isArray(matchSecretData?.claimantAnswers)
    ? (matchSecretData.claimantAnswers as MatchSecretAdminView["claimantAnswers"])
    : fallbackSubmissionAnswers;

  return {
    lostItem,
    foundItem,
    lostSecret: lostSecretSnap.exists()
      ? String(lostSecretSnap.data()?.confidentialDetails ?? "")
      : "",
    foundSecret: foundSecretSnap.exists()
      ? String(foundSecretSnap.data()?.confidentialDetails ?? "")
      : "",
    matchSecret:
      matchSecretData || claimantAnswers
        ? {
            matchId: match.matchId,
            expectedTraitsSummary: String(matchSecretData?.expectedTraitsSummary ?? ""),
            uncertaintyNotes: String(matchSecretData?.uncertaintyNotes ?? ""),
            claimantAnswers,
            advisoryConfidence: matchSecretData?.advisoryConfidence as
              | "high"
              | "medium"
              | "low"
              | undefined,
            advisorySummary:
              typeof matchSecretData?.advisorySummary === "string"
                ? matchSecretData.advisorySummary
                : undefined,
            advisoryDiscrepancies: Array.isArray(matchSecretData?.advisoryDiscrepancies)
              ? (matchSecretData.advisoryDiscrepancies as string[])
              : undefined
          }
        : null,
    recovery
  };
}

export async function reviewMatchAndRecovery(params: {
  matchId: string;
  decision: "approve_recovery" | "mark_recovered" | "reject_match";
  pickupLocation?: string;
  adminNotes?: string;
}): Promise<{ matchId: string; recoveryStatus: string }> {
  if (isCloudFunctionsEnabled) {
    const { functions } = getFirebaseClients();
    if (functions) {
      const fn = httpsCallable<typeof params, { matchId: string; recoveryStatus: string }>(
        functions,
        "reviewMatchAndRecovery"
      );
      const res = await fn(params);
      return res.data;
    }
  }

  // Free Spark-tier Admin Firestore transaction path (enforced by isAdmin() in firestore.rules)
  const { auth, db } = getFirebaseClients();
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error("Administrator sign-in required.");

  const matchSnap = await getDoc(doc(db, "MATCHES", params.matchId));
  if (!matchSnap.exists()) throw new Error("Match record not found.");
  const m = matchSnap.data();

  const desk = params.pickupLocation?.trim() || "Campus Lost & Found Desk (Main Security Office)";
  const batch = writeBatch(db);
  const logRef = doc(collection(db, "ACTIVITY_LOGS"));

  if (params.decision === "approve_recovery") {
    batch.update(doc(db, "MATCHES", params.matchId), {
      verificationStatus: "approved",
      needsAdminReview: false,
      reviewedBy: adminUid,
      reviewedAt: serverTimestamp()
    });
    batch.set(
      doc(db, "RECOVERY", params.matchId),
      {
        recoveryId: params.matchId,
        matchId: params.matchId,
        lostItemId: m.lostItemId,
        foundItemId: m.foundItemId,
        lostUserId: m.lostUserId,
        foundUserId: m.foundUserId,
        approvedBy: adminUid,
        recoveryStatus: "approved_for_pickup",
        pickupLocation: desk,
        adminNotes: params.adminNotes ?? "",
        approvedAt: serverTimestamp(),
        recoveredAt: null
      },
      { merge: true }
    );
    batch.update(doc(db, "ITEMS", String(m.lostItemId)), { status: "matched", updatedAt: serverTimestamp() });
    batch.update(doc(db, "ITEMS", String(m.foundItemId)), { status: "matched", updatedAt: serverTimestamp() });
    batch.set(logRef, {
      logId: logRef.id,
      actorId: adminUid,
      actorRole: "admin",
      action: "approve_recovery",
      targetType: "match",
      targetId: params.matchId,
      summary: `Approved ownership recovery for ${params.matchId} at ${desk}.`,
      createdAt: serverTimestamp()
    });
    await batch.commit();
    return { matchId: params.matchId, recoveryStatus: "approved_for_pickup" };
  }

  if (params.decision === "mark_recovered") {
    batch.update(doc(db, "RECOVERY", params.matchId), {
      recoveryStatus: "recovered",
      recoveredAt: serverTimestamp(),
      adminNotes: params.adminNotes ?? ""
    });
    batch.update(doc(db, "ITEMS", String(m.lostItemId)), { status: "recovered", updatedAt: serverTimestamp() });
    batch.update(doc(db, "ITEMS", String(m.foundItemId)), { status: "recovered", updatedAt: serverTimestamp() });
    batch.set(logRef, {
      logId: logRef.id,
      actorId: adminUid,
      actorRole: "admin",
      action: "mark_recovered",
      targetType: "recovery",
      targetId: params.matchId,
      summary: `Marked recovery ${params.matchId} as recovered.`,
      createdAt: serverTimestamp()
    });
    await batch.commit();
    return { matchId: params.matchId, recoveryStatus: "recovered" };
  }

  batch.update(doc(db, "MATCHES", params.matchId), {
    verificationStatus: "rejected",
    needsAdminReview: false,
    reviewedBy: adminUid,
    reviewedAt: serverTimestamp()
  });
  batch.set(
    doc(db, "RECOVERY", params.matchId),
    {
      recoveryId: params.matchId,
      matchId: params.matchId,
      lostItemId: m.lostItemId,
      foundItemId: m.foundItemId,
      lostUserId: m.lostUserId,
      foundUserId: m.foundUserId,
      approvedBy: adminUid,
      recoveryStatus: "cancelled",
      adminNotes: params.adminNotes ?? "Verification did not confirm ownership.",
      approvedAt: serverTimestamp(),
      recoveredAt: null
    },
    { merge: true }
  );
  batch.set(logRef, {
    logId: logRef.id,
    actorId: adminUid,
    actorRole: "admin",
    action: "reject_match",
    targetType: "match",
    targetId: params.matchId,
    summary: `Rejected candidate match ${params.matchId}.`,
    createdAt: serverTimestamp()
  });
  await batch.commit();
  return { matchId: params.matchId, recoveryStatus: "cancelled" };
}

export async function adminUpdateItemReport(params: {
  itemId: string;
  status?: ItemStatus;
  moderationFlag?: ModerationFlag;
  moderationNote?: string;
}): Promise<void> {
  if (isCloudFunctionsEnabled) {
    const { functions } = getFirebaseClients();
    if (functions) {
      const fn = httpsCallable<typeof params, { itemId: string; updated: boolean }>(
        functions,
        "adminUpdateItem"
      );
      await fn(params);
      return;
    }
  }

  const { auth, db } = getFirebaseClients();
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error("Administrator sign-in required.");

  const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (params.status) updates.status = params.status;
  if (params.moderationFlag) updates.moderationFlag = params.moderationFlag;
  if (typeof params.moderationNote === "string") updates.moderationNote = params.moderationNote;

  const batch = writeBatch(db);
  batch.update(doc(db, "ITEMS", params.itemId), updates);
  const logRef = doc(collection(db, "ACTIVITY_LOGS"));
  batch.set(logRef, {
    logId: logRef.id,
    actorId: adminUid,
    actorRole: "admin",
    action: "admin_update_item",
    targetType: "item",
    targetId: params.itemId,
    summary: `Updated report ${params.itemId} (status=${params.status ?? "unchanged"}, flag=${params.moderationFlag ?? "unchanged"}).`,
    createdAt: serverTimestamp()
  });
  await batch.commit();
}

export async function adminManageUserAccount(params: {
  targetUserId: string;
  role?: UserRole;
  disabled?: boolean;
}): Promise<void> {
  if (isCloudFunctionsEnabled) {
    const { functions } = getFirebaseClients();
    if (functions) {
      const fn = httpsCallable<typeof params, { userId: string; updated: boolean }>(
        functions,
        "adminManageUser"
      );
      await fn(params);
      return;
    }
  }

  const { auth, db } = getFirebaseClients();
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error("Administrator sign-in required.");

  const updates: Record<string, unknown> = {};
  if (params.role) updates.role = params.role;
  if (typeof params.disabled === "boolean") updates.disabled = params.disabled;

  const batch = writeBatch(db);
  batch.update(doc(db, "USERS", params.targetUserId), updates);
  const logRef = doc(collection(db, "ACTIVITY_LOGS"));
  batch.set(logRef, {
    logId: logRef.id,
    actorId: adminUid,
    actorRole: "admin",
    action: "admin_manage_user",
    targetType: "user",
    targetId: params.targetUserId,
    summary: `Updated user ${params.targetUserId} (role=${params.role ?? "unchanged"}, disabled=${params.disabled ?? "unchanged"}).`,
    createdAt: serverTimestamp()
  });
  await batch.commit();
}
