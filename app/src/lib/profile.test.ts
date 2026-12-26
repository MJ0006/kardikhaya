import { expect, it } from "vitest";
import type { Answer } from "./interview";
import { mapSchema, ownPhrases } from "./prompts/profile";

it("keeps only what the person really said, once", () => {
  const answers = [
    { answer: "I drive an auto, and I like cricket." },
    { answer: null },
  ] as Answer[];
  expect(
    ownPhrases(
      ["I drive an auto", "I like cricket", "I drive an auto", "What do you know well?"],
      answers,
    ),
  ).toEqual(["I drive an auto", "I like cricket"]);
});

it("allows only English letters in the search phrase", () => {
  const pattern = new RegExp(mapSchema.properties.trend_phrase.pattern);
  expect(pattern.test("how to price handmade clothes")).toBe(true);
  expect(pattern.test("కుట్టు పని ధరలు ఎలా చెప్పాలి")).toBe(false);
});
