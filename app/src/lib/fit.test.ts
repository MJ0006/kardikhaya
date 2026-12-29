import { expect, test } from "vitest";
import { cutTo, secondsOf, trimShots, xLength } from "./fit";
import { sentences, withoutContacts } from "./make-content";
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

test("Addresses and phone numbers of customers go, their own numbers stay", () => {
  expect(withoutContacts("I wrote to rahul.mehta@fresh-mart.co.in and rang +91 98450 12345, 9845012345 and 098450-12345.")).toBe(
    "I wrote to an email address and rang a phone number, a phone number and a phone number.",
  );
  for (const text of ["6 hours, 100 rupees each, 600 +180 is 780", "1500 1500 1500 in 2023", "On 2026-12-28 at 18:43 I sold 3 bags", "₹45,000 for 12 paintings", "me @ home"]) {
    expect(withoutContacts(text)).toBe(text);
  }
  const from = Date.now();
  withoutContacts("a".repeat(100_000));
  withoutContacts("9 ".repeat(50_000));
  expect(Date.now() - from).toBeLessThan(500);
});
