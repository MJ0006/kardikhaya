import { expect, it } from "vitest";
import { lessonParts } from "./hear-lesson";

const long = "This sentence has exactly fifty letters and signs. ".repeat(9).trim();

it("cuts a lesson only where a sentence ends, and loses nothing", () => {
  const lesson = { paragraphs: [long, "Short one."], task: "Do it now", steps: ["one", "two"], done_when: "You have it." };
  const parts = lessonParts(lesson);
  expect(parts.every((part) => part.length <= 480 && /[.!?]$/.test(part))).toBe(true);
  expect(parts.join(" ").replace(/\s+/g, " ")).toBe(`${long} Short one. Do it now. One. Two. You have it.`);
});

it("knows the full stop of Hindi", () => {
  const paragraph = "यह एक छोटा वाक्य है। ".repeat(40).trim();
  const parts = lessonParts({ paragraphs: [paragraph], task: "a.", steps: [], done_when: "b." });
  expect(parts.length).toBe(2);
  expect(parts[0].endsWith("।")).toBe(true);
});
