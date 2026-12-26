import { expect, it } from "vitest";
import type { Answer } from "./interview";
import { groupAnswers } from "./facts";
import { textIn } from "./prompts/common";
import {
  factsSchema,
  mapSchema,
  ownPhrases,
  toProfile,
  type RawProfile,
} from "./prompts/profile";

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

it("puts a long answer alone, and at most three short ones together", () => {
  const long = "x".repeat(2_000);
  const answers = ["a", long, "b", "c", "d", "e"].map((answer, i) => ({
    n: i + 1,
    answer,
    notes: null,
  })) as Answer[];
  expect(groupAnswers(answers).map((g) => g.map((a) => a.n))).toEqual([
    [1],
    [2],
    [3, 4, 5],
    [6],
  ]);
});

it("asks for more facts from a longer answer", () => {
  const { properties } = factsSchema([
    { answer: "My own name." },
    { answer: "I paint. ".repeat(30) },
  ] as Answer[]) as { properties: Record<string, unknown> };
  expect(properties.answer_1).toMatchObject({ minItems: 1, maxItems: 4 });
  expect(properties.answer_2).toMatchObject({ minItems: 4, maxItems: 9 });
});

it("keeps their own projects and what did not work out", () => {
  const thing = { name: "Checking wallets", for_whom: "friends", experience: "Daily." };
  const raw = {
    main_activity: thing,
    projects: [{ ...thing, name: "CoinDCX", whose: "somebody else's" }],
    tried: [
      { what: "You posted 3 Reels.", result: "did not work out" },
      { what: "You saved your money.", result: "went well" },
    ],
  } as RawProfile;
  const told = { facts: ["You check wallets."], phrases: [] };
  expect(toProfile(raw, told)).toMatchObject({
    projects: [thing],
    tried: ["You posted 3 Reels."],
    facts: told.facts,
  });

  raw.projects.push({ ...thing, name: "My blog", whose: "their own" });
  expect(toProfile(raw, told).projects).toEqual([{ ...thing, name: "My blog" }]);
});

it("allows only English letters for whoever chose English", () => {
  const pattern = new RegExp(textIn("English").pattern ?? "");
  expect(pattern.test("What do you do on Sundays? It\u2019s \u20b9500.")).toBe(true);
  expect(pattern.test("మీరు ఏమి చేస్తారు?")).toBe(false);
  expect(textIn("Telugu")).toEqual({ type: "string" });
});
