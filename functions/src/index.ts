import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onCall } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { GoogleGenAIDetectiveClient } from "./services/geminiService.js";
import { processItemReport } from "./handlers/onItemCreated.js";
import {
  handleAdminManageUser,
  handleAdminReviewAndRecovery,
  handleAdminUpdateItem,
  handleRerunItemMatching,
  handleSubmitOwnershipVerification
} from "./handlers/callables.js";

initializeApp();

const geminiApiKeySecret = defineSecret("GEMINI_API_KEY");
const enforceAppCheck = process.env.ENFORCE_APP_CHECK === "true";

function buildGeminiClient(): GoogleGenAIDetectiveClient | null {
  const apiKey = geminiApiKeySecret.value() || process.env.GEMINI_API_KEY || "";
  if (!apiKey) {
    logger.warn("GEMINI_API_KEY is not configured; using heuristic fallback mode.");
    return null;
  }
  return new GoogleGenAIDetectiveClient(apiKey);
}

export const onItemCreated = onDocumentCreated(
  {
    document: "ITEMS/{itemId}",
    secrets: [geminiApiKeySecret],
    region: "us-central1",
    memory: "512MiB",
    timeoutSeconds: 120
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;

    const db = getFirestore();
    const bucket = getStorage().bucket();
    const gemini = buildGeminiClient();

    await processItemReport(
      { db, bucket, gemini, logger },
      event.params.itemId,
      snapshot.data() as Record<string, unknown>
    );
  }
);

export const submitOwnershipVerification = onCall(
  {
    secrets: [geminiApiKeySecret],
    region: "us-central1",
    enforceAppCheck
  },
  async (request) => {
    const db = getFirestore();
    const gemini = buildGeminiClient();
    return handleSubmitOwnershipVerification({ db, gemini }, request.auth, request.data);
  }
);

export const reviewMatchAndRecovery = onCall(
  {
    region: "us-central1",
    enforceAppCheck
  },
  async (request) => {
    const db = getFirestore();
    return handleAdminReviewAndRecovery({ db }, request.auth, request.data);
  }
);

export const rerunItemMatching = onCall(
  {
    secrets: [geminiApiKeySecret],
    region: "us-central1",
    enforceAppCheck
  },
  async (request) => {
    const db = getFirestore();
    const bucket = getStorage().bucket();
    const gemini = buildGeminiClient();
    return handleRerunItemMatching({ db, bucket, gemini }, request.auth, request.data);
  }
);

export const adminUpdateItem = onCall(
  {
    region: "us-central1",
    enforceAppCheck
  },
  async (request) => {
    const db = getFirestore();
    return handleAdminUpdateItem({ db }, request.auth, request.data);
  }
);

export const adminManageUser = onCall(
  {
    region: "us-central1",
    enforceAppCheck
  },
  async (request) => {
    const db = getFirestore();
    const authAdmin = getAuth();
    return handleAdminManageUser({ db, authAdmin }, request.auth, request.data);
  }
);
