import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { Auth, connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, Firestore, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, Functions, getFunctions } from "firebase/functions";
import { connectStorageEmulator, FirebaseStorage, getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? ""
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

/**
 * Storage uploads and Cloud Functions require Firebase Blaze billing on newer projects.
 * Both remain cleanly gated behind explicit opt-in flags so free Spark-tier development works seamlessly.
 */
export const isImageStorageEnabled = import.meta.env.VITE_ENABLE_IMAGE_STORAGE === "true";
export const isCloudFunctionsEnabled = import.meta.env.VITE_ENABLE_FUNCTIONS === "true";

let emulatorsConnected = false;
let appCheckInitialized = false;

function ensureApp(): FirebaseApp {
  if (!isFirebaseConfigured) {
    throw new Error(
      "Firebase client configuration is missing. Set VITE_FIREBASE_* environment variables."
    );
  }
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

  if (!appCheckInitialized && typeof window !== "undefined") {
    const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
    if (appCheckSiteKey) {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true
      });
    }
    appCheckInitialized = true;
  }

  return app;
}

function maybeConnectEmulators(
  auth: Auth,
  db: Firestore,
  storage: FirebaseStorage | null,
  functions: Functions | null
): void {
  if (emulatorsConnected) return;
  if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    if (storage) connectStorageEmulator(storage, "127.0.0.1", 9199);
    if (functions) connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  }
  emulatorsConnected = true;
}

export function getFirebaseClients(): {
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage | null;
  functions: Functions | null;
} {
  const app = ensureApp();
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = isImageStorageEnabled ? getStorage(app) : null;
  const functions = isCloudFunctionsEnabled ? getFunctions(app, "us-central1") : null;
  maybeConnectEmulators(auth, db, storage, functions);
  return { auth, db, storage, functions };
}
