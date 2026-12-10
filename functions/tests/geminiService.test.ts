import { describe, expect, it, vi } from "vitest";
import { GoogleGenAIDetectiveClient } from "../src/services/geminiService.js";

describe("GoogleGenAIDetectiveClient structured AI integration", () => {
  it("parses multimodal image analysis JSON, strips fences, and redacts leaked PII", async () => {
    const client = new GoogleGenAIDetectiveClient("test-key-only");
    const createMock = vi.fn().mockResolvedValue({
      output_text: JSON.stringify({
        category: "ID Card",
        colors: ["Blue", "White", "Blue"],
        visibleCharacteristics: ["Lanyard hole", "University crest", "ID AB123456"],
        publicSummary: "Campus ID card on blue lanyard; email owner@uni.edu",
        privateVerificationClues: ["Student number ends in 4821"]
      })
    });

    // Inject mock interactions endpoint on underlying GoogleGenAI client
    (client as unknown as { ai: { interactions: { create: typeof createMock } } }).ai = {
      interactions: { create: createMock }
    };

    const result = await client.analyzeItemReport({
      itemName: "University ID",
      reportType: "found",
      userCategory: "ID Card",
      userColor: "Blue",
      userDescription: "Found lanyard near library",
      confidentialDetails: "ID 12345",
      image: { base64: "AAAA", mimeType: "image/jpeg" }
    });

    expect(createMock).toHaveBeenCalledOnce();
    expect(createMock.mock.calls[0][0].model).toBe("gemini-4-hydrogen");
    expect(result.category).toBe("ID Card");
    expect(result.colors).toEqual(["Blue", "White"]);
    expect(result.publicSummary).toContain("[redacted-email]");
    expect(result.publicSummary).not.toContain("owner@uni.edu");
    expect(result.visibleCharacteristics.join(" ")).not.toContain("AB123456");
  });

  it("rejects malformed Gemini JSON via strict Zod validation", async () => {
    const client = new GoogleGenAIDetectiveClient("test-key-only");
    (client as unknown as { ai: { interactions: { create: () => Promise<unknown> } } }).ai = {
      interactions: {
        create: async () => ({
          output_text: JSON.stringify({ matchScore: "not-a-number" })
        })
      }
    };

    await expect(
      client.compareItemsForMatch({
        lostItem: {
          itemId: "l1",
          reportType: "lost",
          itemName: "Phone",
          description: "Black phone",
          imageUrl: null,
          imagePath: null,
          category: "Electronics",
          color: "Black",
          location: "Hall",
          timestampMs: Date.now(),
          userId: "u1",
          status: "open",
          aiStatus: "pending",
          createdAtMs: Date.now()
        },
        lostSecret: "",
        foundItem: {
          itemId: "f1",
          reportType: "found",
          itemName: "Phone",
          description: "Black phone",
          imageUrl: null,
          imagePath: null,
          category: "Electronics",
          color: "Black",
          location: "Hall",
          timestampMs: Date.now(),
          userId: "u2",
          status: "open",
          aiStatus: "pending",
          createdAtMs: Date.now()
        },
        foundSecret: ""
      })
    ).rejects.toThrow();
  });
});
