import type { Shot } from "./fit";
import type { LanguageCode } from "./languages";
import { tidy } from "./prompts/feedback";
import type { Lesson } from "./prompts/lesson";

// The new voices take 500 characters. A whole lesson in one answer would also be too big for Vercel.
const MOST = 480;

// "1 customer": in these languages the voice says the number (okati) and not the word that stands before a thing (oka).
const ONE: Partial<Record<LanguageCode, string>> = { "te-IN": "ఒక", "ta-IN": "ஒரு", "ml-IN": "ഒരു" };
// "1 or 2" and "1 to 3" stay numbers.
const ONE_THING = /(?<![\d.,:/-])(?<![+=x-] )1(?= (?!లేదా|నుండి|నుంచి|మరియు|அல்லது|முதல்|மற்றும்|അല്ലെങ്കിൽ|മുതൽ|x )\p{L})/gu;

// Texts as they are read aloud, cut only where a sentence ends.
function cutParts(texts: string[], code: LanguageCode): string[] {
  const parts: string[] = [];
  for (const text of texts) {
    // The voice makes a pause at a new line.
    let space = "\n";
    for (const sentence of tidy(text.replace(ONE_THING, ONE[code] ?? "1")).split(/(?<=[.!?।॥])\s+/)) {
      const longer = `${parts.at(-1)}${space}${sentence}`;
      if (parts.length > 0 && longer.length <= MOST) parts[parts.length - 1] = longer;
      else parts.push(sentence);
      space = " ";
    }
  }
  return parts;
}

export function lessonParts(
  {
    paragraphs,
    task,
    steps,
    done_when,
  }: Pick<Lesson, "paragraphs" | "task" | "steps" | "done_when">,
  code: LanguageCode,
): string[] {
  return cutParts([...paragraphs, task, ...steps, done_when], code);
}

export const scriptParts = ({ shots }: { shots: Shot[] }, code: LanguageCode): string[] =>
  cutParts(shots.map(({ say }) => say), code);
