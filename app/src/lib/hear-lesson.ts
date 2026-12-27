import { tidy } from "./prompts/feedback";
import type { Lesson } from "./prompts/lesson";

// The new voices take 500 characters. A whole lesson in one answer would also be too big for Vercel.
const MOST = 480;

// The lesson as it is read aloud, cut only where a sentence ends.
export function lessonParts({
  paragraphs,
  task,
  steps,
  done_when,
}: Pick<Lesson, "paragraphs" | "task" | "steps" | "done_when">): string[] {
  const parts: string[] = [];
  for (const text of [...paragraphs, task, ...steps, done_when]) {
    // The voice makes a pause at a new line.
    let space = "\n";
    for (const sentence of tidy(text).split(/(?<=[.!?।॥])\s+/)) {
      const longer = `${parts.at(-1)}${space}${sentence}`;
      if (parts.length > 0 && longer.length <= MOST) parts[parts.length - 1] = longer;
      else parts.push(sentence);
      space = " ";
    }
  }
  return parts;
}
