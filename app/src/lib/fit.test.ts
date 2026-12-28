import { expect, test } from "vitest";
import { cutTo, secondsOf, trimShots, xLength } from "./fit";
import { sentences } from "./make-content";
import { recordedParts } from "./prompts/content";

test("X counts Indian letters as one and ₹ and emojis as two", () => {
  expect(xLength("abc")).toBe(3);
  expect(xLength("నేను")).toBe(4);
  expect(xLength("₹5")).toBe(3);
  expect(xLength("🙂")).toBe(2);
});

test("A text that is too long keeps its whole sentences", () => {
  expect(cutTo(20, "One two. Three four five six.")).toBe("One two.");
  expect(cutTo(100, "One two. Three.")).toBe("One two. Three.");
  expect(cutTo(12, "नमस्ते दुनिया। यह लंबा है।")).toBe("नमस्ते");
});

test("One long sentence is cut between words, and one long word anywhere", () => {
  expect(cutTo(9, "one two three four")).toBe("one two");
  expect(xLength(cutTo(10, "a".repeat(50)))).toBeLessThanOrEqual(10);
  expect(xLength(cutTo(10, "🙂".repeat(50)))).toBeLessThanOrEqual(10);
});

test("A script that is too long loses shots before the last one", () => {
  const shot = (say: string) => ({ seconds: 2, show: null, say });
  const shots = trimShots(["a", "b", "c", "d"].map((letter) => shot(letter.repeat(400))));
  expect(shots.map(({ say }) => say[0])).toEqual(["a", "d"]);
  expect(trimShots([shot("a"), shot("b")])).toHaveLength(2);
  expect(trimShots([shot("word ".repeat(400))])[0].say.length).toBeLessThanOrEqual(1_000);
});

test("The time of a shot grows with what is said", () => {
  expect(secondsOf("Hi.")).toBe(2);
  expect(secondsOf("a".repeat(130))).toBe(10);
});

test("Sentences are cut apart in every language, but not after Rs. or Mr.", () => {
  expect(sentences("He paid Rs. 900. mr. Rao saw it! why?")).toEqual([
    "He paid Rs. 900.",
    "Mr. Rao saw it!",
    "Why?",
  ]);
  expect(sentences("मैंने फोटो ली। वीडियो 4.5 सेकंड का है।")).toEqual(["मैंने फोटो ली।", "वीडियो 4.5 सेकंड का है।"]);
});

test("What they recorded becomes a list without repeats", () => {
  expect(recordedParts("cutting, piping, cutting\nmy hands.")).toEqual(["cutting", "piping", "my hands"]);
  expect(recordedParts("camera, hands: my trunk, writing the price")).toEqual(["my trunk", "writing the price"]);
  expect(recordedParts("hands, screen")).toEqual(["my screen", "my hands"]);
  expect(recordedParts("camera")).toEqual([]);
  expect(recordedParts("hands on the table")).toEqual(["hands on the table"]);
  expect(recordedParts(null)).toEqual([]);
  expect(recordedParts(" , .")).toEqual([]);
});
