/**
 * Secure Admin Bootstrap Script
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json node scripts/set-admin-role.mjs <uid>
 * Sets both Firebase Auth custom claims (`role: 'admin'`) and `USERS/{uid}.role = 'admin'`.
 */
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const uid = process.argv[2];
if (!uid) {
  console.error("Usage: node scripts/set-admin-role.mjs <firebase-user-uid>");
  process.exit(1);
}

initializeApp({ credential: applicationDefault() });

const auth = getAuth();
const db = getFirestore();

const user = await auth.getUser(uid);
await auth.setCustomUserClaims(uid, { ...(user.customClaims ?? {}), role: "admin" });
await db
  .collection("USERS")
  .doc(uid)
  .set(
    {
      userId: uid,
      name: user.displayName || "Campus Administrator",
      email: user.email || "",
      role: "admin",
      createdAt: Timestamp.now()
    },
    { merge: true }
  );

console.log(`Granted admin role (custom claim + USERS/${uid}) to ${user.email || uid}.`);
