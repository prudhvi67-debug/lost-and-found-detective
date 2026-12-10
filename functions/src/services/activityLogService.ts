import type { Firestore } from "firebase-admin/firestore";
import { Timestamp } from "firebase-admin/firestore";

export interface ActivityLogInput {
  actorId: string;
  actorRole: "student" | "admin" | "system";
  action: string;
  targetType: "item" | "match" | "recovery" | "user";
  targetId: string;
  summary: string;
}

export async function recordActivityLog(db: Firestore, input: ActivityLogInput): Promise<void> {
  const docRef = db.collection("ACTIVITY_LOGS").doc();
  await docRef.set({
    logId: docRef.id,
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    summary: input.summary,
    createdAt: Timestamp.now()
  });
}
