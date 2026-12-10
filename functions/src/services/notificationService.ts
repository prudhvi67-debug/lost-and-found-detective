import type { Firestore } from "firebase-admin/firestore";
import { Timestamp } from "firebase-admin/firestore";
import { buildNotificationDedupeId } from "../utils/sanitization.js";

export type NotificationType =
  | "potential_match"
  | "admin_uncertain_match"
  | "verification_submitted"
  | "recovery_approved"
  | "match_rejected"
  | "item_recovered";

export interface NotificationPayload {
  userId: string;
  type: NotificationType;
  refId: string;
  matchId?: string;
  itemId?: string;
  title: string;
  message: string;
}

/**
 * Atomically creates a notification with a deterministic document ID so retries or duplicate triggers
 * never produce duplicate notifications for the same event.
 */
export async function createDeduplicatedNotification(
  db: Firestore,
  payload: NotificationPayload
): Promise<{ created: boolean; notificationId: string }> {
  const notificationId = buildNotificationDedupeId(payload.userId, payload.refId, payload.type);
  const docRef = db.collection("NOTIFICATIONS").doc(notificationId);

  try {
    await docRef.create({
      notificationId,
      userId: payload.userId,
      type: payload.type,
      matchId: payload.matchId ?? null,
      itemId: payload.itemId ?? null,
      title: payload.title,
      message: payload.message,
      read: false,
      dedupeKey: notificationId,
      createdAt: Timestamp.now()
    });
    return { created: true, notificationId };
  } catch (err: unknown) {
    const code = (err as { code?: number | string })?.code;
    // Firestore ALREADY_EXISTS error code is 6 (gRPC) or 'already-exists'
    if (code === 6 || code === "already-exists") {
      return { created: false, notificationId };
    }
    throw err;
  }
}

export async function notifyAllAdmins(
  db: Firestore,
  payload: Omit<NotificationPayload, "userId">
): Promise<number> {
  const adminsSnap = await db.collection("USERS").where("role", "==", "admin").limit(20).get();
  let createdCount = 0;
  for (const adminDoc of adminsSnap.docs) {
    const res = await createDeduplicatedNotification(db, {
      ...payload,
      userId: adminDoc.id
    });
    if (res.created) createdCount += 1;
  }
  return createdCount;
}
