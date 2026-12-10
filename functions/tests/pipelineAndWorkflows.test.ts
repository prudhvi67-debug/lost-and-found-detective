import { describe, expect, it } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { processItemReport } from "../src/handlers/onItemCreated.js";
import {
  handleAdminManageUser,
  handleAdminReviewAndRecovery,
  handleAdminUpdateItem,
  handleSubmitOwnershipVerification
} from "../src/handlers/callables.js";
import { createDeduplicatedNotification } from "../src/services/notificationService.js";
import type { GeminiDetectiveClient } from "../src/services/geminiService.js";

/**
 * Lightweight deterministic in-memory Firestore test double implementing collection/doc/query/batch/create
 * semantics so backend workflows can be verified without requiring Java/Emulator processes.
 */
function createMemoryFirestore() {
  const store = new Map<string, Map<string, Record<string, unknown>>>();
  let autoIdCounter = 0;

  function ensureCollection(name: string): Map<string, Record<string, unknown>> {
    let col = store.get(name);
    if (!col) {
      col = new Map();
      store.set(name, col);
    }
    return col;
  }

  function makeDocRef(colName: string, docId: string) {
    return {
      id: docId,
      async get() {
        const data = ensureCollection(colName).get(docId);
        return {
          id: docId,
          exists: Boolean(data),
          data: () => (data ? { ...data } : undefined)
        };
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        const col = ensureCollection(colName);
        const existing = col.get(docId);
        col.set(docId, opts?.merge && existing ? { ...existing, ...data } : { ...data });
      },
      async update(data: Record<string, unknown>) {
        const col = ensureCollection(colName);
        const existing = col.get(docId);
        if (!existing) throw new Error(`Missing document ${colName}/${docId}`);
        col.set(docId, { ...existing, ...data });
      },
      async create(data: Record<string, unknown>) {
        const col = ensureCollection(colName);
        if (col.has(docId)) {
          const err = new Error("ALREADY_EXISTS") as Error & { code: number };
          err.code = 6;
          throw err;
        }
        col.set(docId, { ...data });
      }
    };
  }

  function makeQuery(
    colName: string,
    filters: Array<{ field: string; op: string; value: unknown }> = [],
    maxLimit?: number
  ) {
    return {
      where(field: string, op: string, value: unknown) {
        return makeQuery(colName, [...filters, { field, op, value }], maxLimit);
      },
      orderBy(_field: string, _dir?: string) {
        return makeQuery(colName, filters, maxLimit);
      },
      limit(n: number) {
        return makeQuery(colName, filters, n);
      },
      async get() {
        const col = ensureCollection(colName);
        let docs = Array.from(col.entries())
          .filter(([, data]) =>
            filters.every((f) => {
              if (f.op === "==") return data[f.field] === f.value;
              if (f.op === "in" && Array.isArray(f.value)) return f.value.includes(data[f.field]);
              return true;
            })
          )
          .map(([id, data]) => ({
            id,
            exists: true,
            data: () => ({ ...data })
          }));
        if (typeof maxLimit === "number") {
          docs = docs.slice(0, maxLimit);
        }
        return { docs };
      }
    };
  }

  const db = {
    collection(colName: string) {
      return {
        doc: (docId?: string) => makeDocRef(colName, docId ?? `auto-${++autoIdCounter}`),
        where: (field: string, op: string, value: unknown) =>
          makeQuery(colName, [{ field, op, value }]),
        orderBy: (field: string, dir?: string) => makeQuery(colName).orderBy(field, dir),
        limit: (n: number) => makeQuery(colName).limit(n)
      };
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) {
          ops.push(() => ref.set(data, opts));
        },
        update(ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>) {
          ops.push(() => ref.update(data));
        },
        async commit() {
          for (const op of ops) await op();
        }
      };
    },
    _dump(colName: string) {
      return Array.from(ensureCollection(colName).entries()).map(([id, data]) => ({ id, ...data }));
    }
  };

  return db as unknown as Firestore & { _dump: (c: string) => Array<Record<string, unknown>> };
}

describe("end-to-end backend AI, notification, verification & admin recovery workflows", () => {
  it("analyzes reports with Gemini, detects matches without leaking secrets, and prevents duplicate notifications", async () => {
    const db = createMemoryFirestore();
    await db.collection("USERS").doc("admin-1").set({ userId: "admin-1", role: "admin", email: "admin@campus.edu" });

    const lostTs = Date.UTC(2026, 11, 5, 9, 0, 0);
    const foundTs = Date.UTC(2026, 11, 5, 12, 0, 0);

    await db.collection("ITEMS").doc("lost-wallet").set({
      itemId: "lost-wallet",
      reportType: "lost",
      itemName: "Navy Leather Wallet",
      description: "Lost navy leather bifold wallet near Engineering Cafeteria",
      imageUrl: null,
      imagePath: null,
      category: "Wallet & Keys",
      color: "Navy",
      location: "Engineering Cafeteria",
      timestamp: lostTs,
      userId: "student-lost",
      status: "open",
      aiStatus: "completed",
      createdAt: lostTs
    });

    await db.collection("ITEMS").doc("found-wallet").set({
      itemId: "found-wallet",
      reportType: "found",
      itemName: "Dark Blue Bifold Wallet",
      description: "Found dark blue leather wallet on Cafeteria table",
      imageUrl: null,
      imagePath: null,
      category: "Wallet & Keys",
      color: "Navy",
      location: "Engineering Cafeteria",
      timestamp: foundTs,
      userId: "student-found",
      status: "open",
      aiStatus: "pending",
      createdAt: foundTs
    });

    await db.collection("ITEM_SECRETS").doc("found-wallet").set({
      itemId: "found-wallet",
      userId: "student-found",
      confidentialDetails: "Contains green metro card #992110 and library receipt"
    });

    const mockGemini: GeminiDetectiveClient = {
      async analyzeItemReport() {
        return {
          category: "Wallet & Keys",
          colors: ["Navy", "Dark Blue"],
          visibleCharacteristics: ["Bifold leather texture", "Stitched trim"],
          publicSummary: "Dark navy bifold leather wallet found near campus cafeteria; contact jane@campus.edu",
          privateVerificationClues: ["Green metro transit card inside", "Library receipt"]
        };
      },
      async compareItemsForMatch() {
        return {
          matchScore: 88,
          matchReasons: ["Same category (Wallet & Keys)", "Matching navy color", "Same cafeteria location"],
          verificationQuestions: [
            "What transit card or pass is stored inside the inner slot?",
            "What paper receipt is folded behind the cash pocket?"
          ],
          expectedTraitsSummary: "Green metro card and campus library receipt",
          uncertaintyNotes: "High confidence visual and location alignment"
        };
      },
      async assessVerificationAnswers() {
        return {
          advisoryConfidence: "high",
          summary: "Claimant accurately identified both hidden contents.",
          discrepancies: []
        };
      }
    };

    const foundDoc = (await db.collection("ITEMS").doc("found-wallet").get()).data()!;
    const result = await processItemReport({ db, gemini: mockGemini }, "found-wallet", foundDoc);

    expect(result.analyzed).toBe(true);
    expect(result.matchesCreated).toBe(1);
    expect(result.aiFallbackUsed).toBe(false);

    // Public summary must have PII redacted
    const updatedFound = (await db.collection("ITEMS").doc("found-wallet").get()).data()!;
    expect(updatedFound.aiStatus).toBe("completed");
    expect(String(updatedFound.aiSummary)).not.toContain("jane@campus.edu");
    expect(String(updatedFound.aiSummary)).toContain("[redacted-email]");

    // Match saved deterministically with disclaimer & questions (no secret answer leakage)
    const matchSnap = await db.collection("MATCHES").doc("lost-wallet__found-wallet").get();
    expect(matchSnap.exists).toBe(true);
    expect(matchSnap.data()?.matchScore).toBe(88);
    expect(matchSnap.data()?.verificationStatus).toBe("pending_verification");
    expect(matchSnap.data()?.disclaimer).toContain("not proof of ownership");

    // Duplicate notification prevention
    const firstNotif = await createDeduplicatedNotification(db, {
      userId: "student-lost",
      type: "potential_match",
      refId: "lost-wallet__found-wallet",
      matchId: "lost-wallet__found-wallet",
      title: "Potential match",
      message: "Already sent"
    });
    expect(firstNotif.created).toBe(false);
    expect(db._dump("NOTIFICATIONS").filter((n) => n.userId === "student-lost")).toHaveLength(1);

    // Unauthorized verification attempt by wrong student must fail
    await expect(
      handleSubmitOwnershipVerification(
        { db, gemini: mockGemini },
        { uid: "random-student", token: { role: "student" } },
        { matchId: "lost-wallet__found-wallet", answers: [{ questionId: "q_1", answer: "Metro card" }] }
      )
    ).rejects.toMatchObject({ code: "permission-denied" });

    // Owner submits verification -> status moves to submitted_for_review (NEVER auto-approved)
    const verifyRes = await handleSubmitOwnershipVerification(
      { db, gemini: mockGemini },
      { uid: "student-lost", token: { role: "student" } },
      {
        matchId: "lost-wallet__found-wallet",
        answers: [
          { questionId: "q_1", answer: "Green metro card" },
          { questionId: "q_2", answer: "Library receipt" }
        ]
      }
    );
    expect(verifyRes.verificationStatus).toBe("submitted_for_review");

    // Non-admin cannot approve recovery
    await expect(
      handleAdminReviewAndRecovery(
        { db },
        { uid: "student-lost", token: { role: "student" } },
        { matchId: "lost-wallet__found-wallet", decision: "approve_recovery" }
      )
    ).rejects.toMatchObject({ code: "permission-denied" });

    // Admin cannot mark recovered before approving pickup
    await expect(
      handleAdminReviewAndRecovery(
        { db },
        { uid: "admin-1", token: { role: "admin" } },
        { matchId: "lost-wallet__found-wallet", decision: "mark_recovered" }
      )
    ).rejects.toMatchObject({ code: "failed-precondition" });

    // Admin approves recovery -> RECOVERY created, items marked matched
    const approveRes = await handleAdminReviewAndRecovery(
      { db },
      { uid: "admin-1", token: { role: "admin" } },
      {
        matchId: "lost-wallet__found-wallet",
        decision: "approve_recovery",
        pickupLocation: "Main Security Desk"
      }
    );
    expect(approveRes.recoveryStatus).toBe("approved_for_pickup");

    // Admin marks recovered -> RECOVERY & ITEMS updated to recovered
    const recoveredRes = await handleAdminReviewAndRecovery(
      { db },
      { uid: "admin-1", token: { role: "admin" } },
      { matchId: "lost-wallet__found-wallet", decision: "mark_recovered" }
    );
    expect(recoveredRes.recoveryStatus).toBe("recovered");

    const finalLost = (await db.collection("ITEMS").doc("lost-wallet").get()).data()!;
    const finalFound = (await db.collection("ITEMS").doc("found-wallet").get()).data()!;
    const finalRecovery = (await db.collection("RECOVERY").doc("lost-wallet__found-wallet").get()).data()!;
    expect(finalLost.status).toBe("recovered");
    expect(finalFound.status).toBe("recovered");
    expect(finalRecovery.recoveryStatus).toBe("recovered");
    expect(finalRecovery.approvedBy).toBe("admin-1");

    // Admin report moderation & user management + activity log trail
    await expect(
      handleAdminUpdateItem(
        { db },
        { uid: "student-lost", token: { role: "student" } },
        { itemId: "lost-wallet", moderationFlag: "suspicious" }
      )
    ).rejects.toMatchObject({ code: "permission-denied" });

    await handleAdminUpdateItem(
      { db },
      { uid: "admin-1", token: { role: "admin" } },
      { itemId: "lost-wallet", moderationFlag: "duplicate", moderationNote: "Duplicate of #2" }
    );
    expect((await db.collection("ITEMS").doc("lost-wallet").get()).data()?.moderationFlag).toBe("duplicate");

    await db.collection("USERS").doc("student-lost").set({
      userId: "student-lost",
      name: "Student",
      email: "s@campus.edu",
      role: "student",
      disabled: false
    });
    await handleAdminManageUser(
      { db },
      { uid: "admin-1", token: { role: "admin" } },
      { targetUserId: "student-lost", disabled: true }
    );
    expect((await db.collection("USERS").doc("student-lost").get()).data()?.disabled).toBe(true);
    expect(db._dump("ACTIVITY_LOGS").length).toBeGreaterThanOrEqual(4);
  });

  it("handles Gemini API errors gracefully using deterministic heuristic fallback", async () => {
    const db = createMemoryFirestore();
    const ts = Date.UTC(2026, 11, 5, 10, 0, 0);

    await db.collection("ITEMS").doc("lost-1").set({
      itemId: "lost-1",
      reportType: "lost",
      itemName: "Black Sony Headphones",
      description: "Black Sony wireless headphones left in Auditorium B",
      imageUrl: null,
      imagePath: null,
      category: "Electronics",
      color: "Black",
      location: "Auditorium B",
      timestamp: ts,
      userId: "u1",
      status: "open",
      aiStatus: "completed",
      createdAt: ts
    });

    await db.collection("ITEMS").doc("found-1").set({
      itemId: "found-1",
      reportType: "found",
      itemName: "Black Sony Headphones",
      description: "Found black Sony wireless headphones on Auditorium B front row",
      imageUrl: null,
      imagePath: null,
      category: "Electronics",
      color: "Black",
      location: "Auditorium B",
      timestamp: ts + 3600_000,
      userId: "u2",
      status: "open",
      aiStatus: "pending",
      createdAt: ts + 3600_000
    });

    const failingGemini: GeminiDetectiveClient = {
      async analyzeItemReport() {
        throw new Error("Simulated Gemini quota outage");
      },
      async compareItemsForMatch() {
        throw new Error("Simulated Gemini quota outage");
      },
      async assessVerificationAnswers() {
        throw new Error("Simulated Gemini quota outage");
      }
    };

    const foundDoc = (await db.collection("ITEMS").doc("found-1").get()).data()!;
    const res = await processItemReport({ db, gemini: failingGemini }, "found-1", foundDoc);

    expect(res.analyzed).toBe(true);
    expect(res.aiFallbackUsed).toBe(true);
    expect(res.matchesCreated).toBe(1);

    const itemAfter = (await db.collection("ITEMS").doc("found-1").get()).data()!;
    expect(itemAfter.aiStatus).toBe("fallback");

    const matchAfter = (await db.collection("MATCHES").doc("lost-1__found-1").get()).data()!;
    expect(matchAfter.aiFallback).toBe(true);
    expect(matchAfter.needsAdminReview).toBe(true);
  });
});
