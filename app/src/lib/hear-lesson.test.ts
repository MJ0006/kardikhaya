import { expect, it } from "vitest";
import { lessonParts, scriptParts } from "./hear-lesson";

const long = "This sentence has exactly fifty letters and signs. ".repeat(9).trim();

it("cuts a lesson only where a sentence ends, and loses nothing", () => {
  const lesson = { paragraphs: [long, "Short one."], task: "Do it now", steps: ["one", "two"], done_when: "You have it." };
  const parts = lessonParts(lesson, "en-IN");
  expect(parts.every((part) => part.length <= 480 && /[.!?]$/.test(part))).toBe(true);
  expect(parts.join(" ").replace(/\s+/g, " ")).toBe(`${long} Short one. Do it now. One. Two. You have it.`);
});

it("reads a script without its seconds and pictures", () => {
  const shots = [
    { seconds: 3, show: null, say: "I learned to set a price." },
    { seconds: 5, show: "my hands", say: long },
    { seconds: 2, show: null, say: "Try it with 1 thing." },
  ];
  const parts = scriptParts({ shots }, "en-IN");
  expect(parts.every((part) => part.length <= 480)).toBe(true);
  expect(parts.join(" ").replace(/\s+/g, " ")).toBe(`I learned to set a price. ${long} Try it with 1 thing.`);
});

it("knows the full stop of Hindi", () => {
  const paragraph = "यह एक छोटा वाक्य है। ".repeat(40).trim();
  const parts = lessonParts({ paragraphs: [paragraph], task: "a.", steps: [], done_when: "b." }, "hi-IN");
  expect(parts.length).toBe(2);
  expect(parts[0].endsWith("।")).toBe(true);
});

it("says one thing with the word that stands before it, and leaves every other number alone", () => {
  const heard = (task: string, code: "te-IN" | "ta-IN" | "en-IN") => lessonParts({ paragraphs: [], task, steps: [], done_when: "." }, code)[0].split("\n")[0];
  expect(heard("1 కస్టమర్‌కు పంపండి. 1 మెసేజ్ చాలు.", "te-IN")).toBe("ఒక కస్టమర్‌కు పంపండి. ఒక మెసేజ్ చాలు.");
  expect(heard("நீங்கள் 1 பயணியிடம் பேசுங்கள்.", "ta-IN")).toBe("நீங்கள் ஒரு பயணியிடம் பேசுங்கள்.");
  for (const same of ["1 లేదా 2 సార్లు.", "11 బ్లౌజులు, 1500 రూపాయలు, 2.1 మీటర్లు.", "200 + 1 = 201."]) expect(heard(same, "te-IN")).toBe(same);
  expect(heard("Send 1 message.", "en-IN")).toBe("Send 1 message.");
});
