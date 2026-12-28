import type { LanguageCode } from "./languages";
import { isInWrongLanguage } from "./prompts/lesson";
import {
  mapMessages,
  mapSchema,
  translateMessages,
  translateSchema,
  type BrandMap,
  type Profile,
} from "./prompts/profile";
import { askJson, decideAll } from "./sarvam";

// "Build a landing page" came again although "Write a landing page" was finished.
async function notFinished(userId: string | null, finished: string[], steps: string[]): Promise<string[]> {
  if (finished.length === 0) return steps;
  const same = await decideAll(
    userId,
    { finished_steps: finished, new_steps: Object.fromEntries(steps.map((step, i) => [i + 1, step])) },
    steps.map((_, i) => ({
      question: `Is new step ${i + 1} the same work as one of the finished_steps, only in other words?`,
      criteria: ["No, it is other work, or what comes after a finished step.", "A finished step with a small change.", "Yes, the same work."],
    })),
  );
  return steps.filter((_, i) => same[i] < 1);
}

// Finished steps stay finished when the map is made again: in the words they had, or in the new language.
export async function makeMap(
  userId: string | null,
  { code, name }: { code: LanguageCode; name: string },
  profile: Profile,
  before: BrandMap | null,
): Promise<BrandMap> {
  const marks = before?.marks;
  let finished = marks?.done.map(({ step }) => step) ?? [];
  if (marks && finished.length > 0 && marks.language !== code) {
    const old = finished;
    for (let time = 0; time < 2; time++) {
      const lines = await askJson<Record<string, string>>(
        userId,
        "translation",
        translateSchema(old.length),
        translateMessages(name, old),
      );
      finished = old.map((_, i) => lines[`translation_${i + 1}`]);
      if (!isInWrongLanguage(name, finished, [])) break;
    }
  }
  const ask = () => askJson<BrandMap>(userId, "map", mapSchema, mapMessages(name, profile, finished));
  let map = await ask();
  if (!marks) return map;
  let fresh = await notFinished(userId, finished, map.next_steps);
  if (fresh.length < 2) {
    map = await ask();
    fresh = await notFinished(userId, finished, map.next_steps);
  }
  return {
    ...map,
    next_steps: [...finished, ...fresh],
    // The new steps are compared with all days again, and nobody has opened one of them.
    marks: {
      id: marks.id,
      language: code,
      done: marks.done.map((mark, i) => ({ ...mark, step: finished[i] })),
      open: [],
      days: [],
    },
  };
}
