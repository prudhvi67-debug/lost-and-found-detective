import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
  verifyPasswordResetCode
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import { getFirebaseClients } from "../lib/firebase";
import type { UserProfile, UserRole } from "../types/models";

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === "number") return value;
  return Date.now();
}

export function mapAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Please verify your credentials and try again.";
    case "auth/weak-password":
      return "Password is too weak. Choose at least 8 characters with letters and numbers.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment before trying again.";
    case "auth/expired-action-code":
    case "auth/invalid-action-code":
      return "This password reset link has expired or already been used. Request a new reset link.";
    case "auth/user-disabled":
      return "Your account has been disabled by an administrator.";
    case "auth/network-request-failed":
      return "Network error while contacting authentication services.";
    default:
      return err instanceof Error && !err.message.includes("Firebase:")
        ? err.message
        : "Authentication failed. Please check your details and try again.";
  }
}

export async function fetchOrProvisionUserProfile(user: User): Promise<UserProfile> {
  const { auth, db } = getFirebaseClients();
  const tokenResult = await user.getIdTokenResult();
  const claimRole: UserRole = tokenResult.claims.role === "admin" ? "admin" : "student";

  const userRef = doc(db, "USERS", user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    if (data.disabled === true) {
      await signOut(auth);
      throw new Error("Your account has been suspended by a campus administrator.");
    }
    const docRole: UserRole = data.role === "admin" ? "admin" : "student";
    return {
      userId: user.uid,
      name: String(data.name ?? user.displayName ?? "Campus User"),
      email: String(data.email ?? user.email ?? ""),
      role: claimRole === "admin" || docRole === "admin" ? "admin" : "student",
      disabled: Boolean(data.disabled),
      createdAtMs: toMillis(data.createdAt)
    };
  }

  const fallbackName = user.displayName?.trim() || user.email?.split("@")[0] || "Campus Student";
  await setDoc(userRef, {
    userId: user.uid,
    name: fallbackName,
    email: user.email ?? "",
    role: "student",
    disabled: false,
    createdAt: serverTimestamp()
  });

  return {
    userId: user.uid,
    name: fallbackName,
    email: user.email ?? "",
    role: claimRole,
    disabled: false,
    createdAtMs: Date.now()
  };
}

export async function registerStudentAccount(params: {
  name: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const { auth, db } = getFirebaseClients();
  const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
  await updateProfile(cred.user, { displayName: params.name });

  await setDoc(doc(db, "USERS", cred.user.uid), {
    userId: cred.user.uid,
    name: params.name,
    email: params.email,
    role: "student",
    disabled: false,
    createdAt: serverTimestamp()
  });

  return {
    userId: cred.user.uid,
    name: params.name,
    email: params.email,
    role: "student",
    disabled: false,
    createdAtMs: Date.now()
  };
}

export async function signInAccount(params: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const { auth } = getFirebaseClients();
  const cred = await signInWithEmailAndPassword(auth, params.email, params.password);
  return fetchOrProvisionUserProfile(cred.user);
}

export async function requestPasswordResetEmail(email: string): Promise<void> {
  const { auth } = getFirebaseClients();
  await sendPasswordResetEmail(auth, email, {
    url: `${window.location.origin}/login`,
    handleCodeInApp: false
  });
}

export async function verifyResetActionCode(oobCode: string): Promise<string> {
  const { auth } = getFirebaseClients();
  return verifyPasswordResetCode(auth, oobCode);
}

export async function confirmResetWithNewPassword(
  oobCode: string,
  newPassword: string
): Promise<void> {
  const { auth } = getFirebaseClients();
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function signOutAccount(): Promise<void> {
  const { auth } = getFirebaseClients();
  await signOut(auth);
}
