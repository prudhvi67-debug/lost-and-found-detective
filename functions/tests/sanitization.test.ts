import { describe, expect, it } from "vitest";
import {
  buildDeterministicMatchId,
  buildNotificationDedupeId,
  clampScore,
  normalizeStringArray,
  redactSensitiveText
} from "../src/utils/sanitization.js";

describe("sanitization & identifier utilities", () => {
  it("redacts emails, phone numbers, and ID codes from public strings", () => {
    const raw =
      "Student ID AB123456 belonging to jane.doe@campus.edu, call +91 98765 43210 if found.";
    const cleaned = redactSensitiveText(raw);
    expect(cleaned).not.toContain("AB123456");
    expect(cleaned).not.toContain("jane.doe@campus.edu");
    expect(cleaned).not.toContain("98765");
    expect(cleaned).toContain("[redacted-id]");
    expect(cleaned).toContain("[redacted-email]");
    expect(cleaned).toContain("[redacted-number]");
  });

  it("normalizes and deduplicates characteristic lists while bounding length", () => {
    const out = normalizeStringArray(
      ["Navy blue", "navy blue", "Zipper pocket", "  ", "Leather strap", "Tag"],
      3
    );
    expect(out).toEqual(["Navy blue", "Zipper pocket", "Leather strap"]);
  });

  it("generates deterministic match and notification dedupe IDs", () => {
    expect(buildDeterministicMatchId("lost-1", "found-9")).toBe("lost-1__found-9");
    expect(buildNotificationDedupeId("u1", "lost-1__found-9", "potential_match")).toBe(
      "u1__lost-1__found-9__potential_match"
    );
  });

  it("clamps match scores cleanly between 0 and 100", () => {
    expect(clampScore(-12)).toBe(0);
    expect(clampScore(84.6)).toBe(85);
    expect(clampScore(140)).toBe(100);
    expect(clampScore(Number.NaN)).toBe(0);
  });
});
