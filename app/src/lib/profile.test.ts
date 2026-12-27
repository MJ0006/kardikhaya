import { expect, it } from "vitest";
import type { Answer } from "./interview";
import { groupAnswers } from "./facts";
import { textIn } from "./prompts/common";
import {
  factsMessages,
  factsSchema,
  mapSchema,
  ownPhrases,
  sentencesOf,
  type RawProfile,
} from "./prompts/profile";
import { toProfile, worksOf } from "./make-profile";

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

it("cuts an answer into sentences and loses nothing", () => {
  expect(
    sentencesOf(
      "Pricing! My hands shake when I say it. I used ON CONFLICT ... DO NOTHING for it. It cost Rs. 500 for the first one. OK.",
    ),
  ).toEqual([
    "Pricing! My hands shake when I say it.",
    "I used ON CONFLICT ... DO NOTHING for it.",
    "It cost Rs. 500 for the first one. OK.",
  ]);
  expect(sentencesOf("मैं ब्लाउज बनाती हूँ और बेचती हूँ। मेरे पास दो मशीनें हैं, एक नई है।")).toHaveLength(2);
  expect(sentencesOf("English")).toEqual(["English"]);
});

// "You saved her bangles" and "You fear ..." came from such words in the prompt, and a least number of facts made it invent some.
it("asks for facts without examples and without a number of facts", () => {
  const ravi = { question: "What do you know?", answer: "I am Ravi." } as Answer;
  const asked = factsMessages("తెలుగు", ravi, [ravi], ["I am Ravi."])[1].content as string;
  expect(asked).toContain("Question: What do you know?\nAnswer: I am Ravi.");
  expect(asked).toContain("line_1: I am Ravi.");
  expect(asked).not.toMatch(/\b(saved|fear|earned|never|do not|for example|such as)\b/i);
  expect(factsSchema(2).properties).toMatchObject({ line_1: { type: "string" }, line_2: { type: "string" } });
});

const none = { about: 0, known: 0, gaps: 0, goal: 0, tried: 0, project: null };

it("puts the facts into the profile word for word", () => {
  const facts = ["You are Meena.", "You paint.", "You cannot ask a price.", "Your show was empty.", "You want to sell."];
  const raw = {
    projects: [{ name: "Paintings", for_whom: "a cafe", whose: "their own" }],
  } as RawProfile;
  expect(
    toProfile(raw, { facts, phrases: [] }, [
      { ...none, about: 0.96, gaps: 0.88 },
      { ...none, known: 0.9, project: 0 },
      { ...none, gaps: 0.8, known: 0.3, project: 0 },
      { ...none, tried: 0.9 },
      { ...none, goal: 0.9 },
    ], "personal"),
  ).toMatchObject({
    brand: "personal",
    facts,
    summary: "You are Meena. You want to sell.",
    known: ["You paint."],
    gaps: ["You cannot ask a price."],
    tried: ["Your show was empty."],
    goal: "You want to sell.",
    projects: [{ name: "Paintings", for_whom: "a cafe", experience: "You paint. You cannot ask a price." }],
  });
});

it("always has something that is hard, because the ideas start from it", () => {
  const raw = { main_activity: { name: "Driving", for_whom: "passengers" }, projects: [] } as unknown as RawProfile;
  const facts = ["You drive.", "English is new to you."];
  const profile = toProfile(raw, { facts, phrases: [] }, [none, { ...none, gaps: 0.4 }], "none");
  expect(profile.gaps).toEqual(["English is new to you."]);
  expect(profile.projects).toEqual([{ name: "Driving", for_whom: "passengers", experience: "" }]);
});

it("keeps their own work, and their main activity when they have none", () => {
  const thing = { name: "Checking wallets", for_whom: "friends" };
  const used = { ...thing, name: "CoinDCX", whose: "somebody else's" as const };
  const blog = { ...thing, name: "My blog", whose: "their own" as const };
  const raw = { main_activity: thing, projects: [used] } as unknown as RawProfile;
  expect(worksOf(raw)).toEqual([{ ...thing, whose: "their own" }, used]);

  raw.projects = [used, blog];
  const sorted = [{ ...none, project: 0 }, { ...none, project: 1 }];
  const profile = toProfile(raw, { facts: ["You use CoinDCX.", "You write."], phrases: [] }, sorted, "none");
  expect(profile.projects).toEqual([{ name: "My blog", for_whom: "friends", experience: "You write." }]);
});

it("allows only English letters for whoever chose English", () => {
  const pattern = new RegExp(textIn("English").pattern ?? "");
  expect(pattern.test("What do you do on Sundays? It\u2019s \u20b9500.")).toBe(true);
  expect(pattern.test("మీరు ఏమి చేస్తారు?")).toBe(false);
  expect(textIn("Telugu")).toEqual({ type: "string" });
});
