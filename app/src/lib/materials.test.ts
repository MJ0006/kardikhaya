import { expect, it, vi } from "vitest";

const { askJson, judge } = vi.hoisted(() => ({ askJson: vi.fn(), judge: vi.fn() }));
vi.mock("./sarvam", () => ({ askJson, judge }));
vi.mock("./supabase/server", () => ({ getUserId: vi.fn() }));

import type { Answer } from "./interview";
import { fileNumber, linkIn, materialNames, notesFrom, sourcesOf } from "./materials";

const row = (n: number, answer: string, topic: string | null = null): Answer => ({
  n, round: "basics", topic, level: null, question: "Q", answer, notes: null, skipped: false, depth: null,
});
const PAGE = "I sell clay lamps to 12 temples in my town.\nOne lamp costs 45 rupees with paint.";
const answers = [row(1, "I am a potter and I live near a river."), row(1001, PAGE, "https://lamps.example/")];

it("takes links as people write them", () => {
  expect(linkIn("lamps.example")).toBe("https://lamps.example/");
  expect(linkIn(" https://lamps.example/a?b=1 ")).toBe("https://lamps.example/a?b=1");
  for (const bad of ["", "hello", "hello. how are you", "javascript:alert(1)", "file:///c:/a.b", "a@b.example c", 5, null, "a.b/".repeat(200)]) {
    expect(linkIn(bad)).toBeNull();
  }
});

it("takes only files from their own folder with one of the 3 numbers", () => {
  expect(fileNumber("u1", "u1/interview/1011.pdf")).toBe(1011);
  for (const bad of ["u2/interview/1011.pdf", "u1/3/1011.pdf", "u1/interview/1001.pdf", "u1/interview/1014.pdf", "u1/interview/1011.exe", "u1/interview/1011.pdf.exe", "u1/interview/../../u2/interview/1011.pdf", "u1/interview/1011", undefined, 7]) {
    expect(fileNumber("u1", bad)).toBeNull();
  }
});

it("names the page behind a fact, and none behind an answer", () => {
  expect(materialNames(answers)).toEqual(["https://lamps.example/"]);
  const profile = {
    facts: ["You are a potter.", "You sell clay lamps to 12 temples.", "One lamp costs 45 rupees."],
    said: ["I am a potter and I live near a river.", ...PAGE.split("\n")],
  };
  expect(sourcesOf(profile, answers)).toEqual({
    "You sell clay lamps to 12 temples.": "https://lamps.example/",
    "One lamp costs 45 rupees.": "https://lamps.example/",
  });
  expect(sourcesOf({}, answers)).toEqual({});
});

const noul = (value: number) => ({ type: "noul", noul: value });

it("keeps only notes that stand in the text", async () => {
  askJson.mockResolvedValueOnce({ notes: ["I sell\nlamps.", " ", "I won a prize."] });
  judge.mockResolvedValueOnce({ true_0: noul(0.9), true_1: noul(0.1) });
  expect(await notesFrom("u1", "English", answers[0], null, "x".repeat(50_000))).toEqual(["I sell lamps."]);
  expect(judge.mock.calls[0][1].their_work).toHaveLength(12_000);
  askJson.mockResolvedValueOnce({ notes: [] });
  expect(await notesFrom("u1", "English", answers[0], "a.pdf", "Sign in")).toEqual([]);
  expect(judge).toHaveBeenCalledTimes(1);
});

it("keeps nothing about somebody else, nothing private, and no phone number or email address", async () => {
  const kept = ["One lamp costs 45,000 rupees.", "I worked there from 2015 to 2021 with 12 people."];
  askJson.mockResolvedValueOnce({
    notes: [...kept, "She made 140 costumes.", "I have two children.", "My reference has the number 00000 99999.", "Write to a@b.example."],
  });
  judge.mockResolvedValueOnce(
    Object.fromEntries([0, 1, 2, 3].flatMap((i) => [[`true_${i}`, noul(0.9)], [`other_${i}`, noul(i === 2 ? 0.9 : 0.1)], [`private_${i}`, noul(i === 3 ? 0.9 : 0.1)]])),
  );
  expect(await notesFrom("u1", "English", answers[0], null, "x")).toEqual(kept);
  expect(Object.keys(judge.mock.lastCall![2])).toHaveLength(12);
});
