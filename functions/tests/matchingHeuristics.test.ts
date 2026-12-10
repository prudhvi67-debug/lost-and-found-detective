import { describe, expect, it } from "vitest";
import {
  buildFallbackMatchComparison,
  rankTopCandidates,
  scoreCandidateHeuristic
} from "../src/services/matchingHeuristics.js";
import type { ItemRecord } from "../src/types/domain.js";

const BASE_TIME = Date.UTC(2026, 11, 1, 10, 0, 0);

function makeItem(overrides: Partial<ItemRecord>): ItemRecord {
  return {
    itemId: "item-1",
    reportType: "lost",
    itemName: "MacBook Pro 14",
    description: "Silver laptop in dark navy sleeve with campus sticker",
    imageUrl: null,
    imagePath: null,
    category: "Electronics",
    color: "Silver",
    location: "Central Library 2nd Floor",
    timestampMs: BASE_TIME,
    userId: "student-1",
    status: "open",
    aiStatus: "completed",
    createdAtMs: BASE_TIME,
    ...overrides
  };
}

describe("matchingHeuristics", () => {
  it("gives high heuristic score to matching category, color, location, text, and chronological timestamps", () => {
    const lost = makeItem({ itemId: "lost-1", reportType: "lost", userId: "u-lost" });
    const found = makeItem({
      itemId: "found-1",
      reportType: "found",
      userId: "u-found",
      itemName: "Silver MacBook Laptop",
      description: "Found silver laptop inside dark navy sleeve near Central Library desk",
      timestampMs: BASE_TIME + 2 * 60 * 60 * 1000
    });

    const result = scoreCandidateHeuristic(lost, found);
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.reasons.some((r) => r.includes("Matching category"))).toBe(true);
    expect(result.reasons.some((r) => r.includes("Timestamps"))).toBe(true);
  });

  it("penalizes implausible timestamps where found precedes lost by more than a week", () => {
    const lost = makeItem({ itemId: "lost-1", reportType: "lost", userId: "u-lost" });
    const foundMuchEarlier = makeItem({
      itemId: "found-old",
      reportType: "found",
      userId: "u-found",
      timestampMs: BASE_TIME - 14 * 24 * 60 * 60 * 1000
    });
    const foundAfter = makeItem({
      itemId: "found-after",
      reportType: "found",
      userId: "u-found",
      timestampMs: BASE_TIME + 3 * 60 * 60 * 1000
    });

    const earlierScore = scoreCandidateHeuristic(lost, foundMuchEarlier).score;
    const afterScore = scoreCandidateHeuristic(lost, foundAfter).score;
    expect(afterScore - earlierScore).toBeGreaterThanOrEqual(20);
  });

  it("filters out same-user items, closed/recovered items, and limits candidate count", () => {
    const lost = makeItem({ itemId: "lost-1", reportType: "lost", userId: "u-lost" });
    const candidates: ItemRecord[] = [
      makeItem({ itemId: "same-user", reportType: "found", userId: "u-lost" }),
      makeItem({ itemId: "recovered", reportType: "found", userId: "u2", status: "recovered" }),
      makeItem({
        itemId: "unrelated",
        reportType: "found",
        userId: "u3",
        category: "Clothing",
        color: "Yellow",
        location: "Gym",
        itemName: "Raincoat",
        description: "Bright yellow waterproof jacket left on bleachers",
        timestampMs: BASE_TIME - 20 * 24 * 60 * 60 * 1000
      }),
      makeItem({ itemId: "valid-1", reportType: "found", userId: "u4" }),
      makeItem({ itemId: "valid-2", reportType: "found", userId: "u5" })
    ];

    const ranked = rankTopCandidates(lost, candidates, 1, 20);
    expect(ranked).toHaveLength(1);
    expect(["valid-1", "valid-2"]).toContain(ranked[0].item.itemId);
  });

  it("builds a transparent fallback comparison when AI is unavailable", () => {
    const lost = makeItem({ itemId: "lost-1", reportType: "lost" });
    const found = makeItem({ itemId: "found-1", reportType: "found", userId: "u2" });
    const heuristic = scoreCandidateHeuristic(lost, found);
    const fallback = buildFallbackMatchComparison(lost, found, heuristic);

    expect(fallback.matchScore).toBe(heuristic.score);
    expect(fallback.verificationQuestions.length).toBeGreaterThanOrEqual(2);
    expect(fallback.matchReasons.join(" ")).toContain("fallback");
  });
});
