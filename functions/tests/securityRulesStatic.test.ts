import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(import.meta.dirname, "../..");
const firestoreRules = fs.readFileSync(path.join(rootDir, "firestore.rules"), "utf8");
const storageRules = fs.readFileSync(path.join(rootDir, "storage.rules"), "utf8");

describe("Firebase Security Rules structural invariants", () => {
  it("enforces role escalation protection and private isolation in firestore.rules", () => {
    expect(firestoreRules).toContain("request.resource.data.role == 'student'");
    expect(firestoreRules).toContain("request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name'])");
    expect(firestoreRules).toContain("match /ITEM_SECRETS/{itemId}");
    expect(firestoreRules).toContain("match /MATCH_SECRETS/{matchId}");
    expect(firestoreRules).toContain("match /VERIFICATION_SUBMISSIONS/{matchId}");
    expect(firestoreRules).toContain("match /ACTIVITY_LOGS/{logId}");
    expect(firestoreRules).toContain("allow read, write: if isAdmin();");
    expect(firestoreRules).toContain("match /{document=**}");
  });

  it("enforces authenticated path ownership, 5MB limit, and image MIME allowlist in storage.rules", () => {
    expect(storageRules).toContain("request.auth.uid == userId");
    expect(storageRules).toContain("5 * 1024 * 1024");
    expect(storageRules).toContain("image/(jpeg|png|webp)");
    expect(storageRules).toContain("match /{allPaths=**}");
  });
});
