import { describe, expect, it } from "vitest";
import { LONG_ANSWER, condense, splitText } from "./notes";

describe("condense", () => {
  it("returns null for a short answer without making network calls", async () => {
    const result = await condense(
      "user-1",
      "a".repeat(LONG_ANSWER),
      "Who are you?",
      "English",
    );
    expect(result).toBeNull();
  });
});

describe("splitText", () => {
  it("splits 25,000 characters into 5 balanced parts keeping every word in order", () => {
    const sentences: string[] = [];
    let length = 0;
    let i = 0;
    while (length < 25_000) {
      const sentence = `Sentence ${i} shares a concrete detail about work item ${i}. `;
      sentences.push(sentence);
      length += sentence.length;
      i++;
    }
    const text = sentences.join("").slice(0, 25_000);
    const parts = splitText(text, 6_000);

    expect(parts).toHaveLength(5);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(6_500);
      expect(part.length).toBeGreaterThanOrEqual(3_500);
    }
    expect(parts.join("")).toBe(text);
    expect(parts.join("").trim().split(/\s+/)).toEqual(
      text.trim().split(/\s+/),
    );
  });

  it("handles text without any spaces", () => {
    const text = "x".repeat(25_000);
    const parts = splitText(text, 6_000);

    expect(parts).toHaveLength(5);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(6_500);
      expect(part.length).toBeGreaterThanOrEqual(3_500);
    }
    expect(parts.join("")).toBe(text);
  });
});
