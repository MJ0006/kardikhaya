import type { Answer } from "./interview";
import {
  factsMessages,
  factsSchema,
  ownPhrases,
  type Facts,
} from "./prompts/profile";
import { askJson } from "./sarvam";

const MAX_ANSWERS = 3;
const MAX_LENGTH = 1_200;

// Small groups, because the model skips the last things in a long text. A long answer stands alone.
export function groupAnswers(answers: Answer[]): Answer[][] {
  const groups: Answer[][] = [];
  let length = 0;
  for (const answer of answers) {
    const size = (answer.notes ?? answer.answer ?? "").length;
    const last = groups.at(-1);
    if (last && last.length < MAX_ANSWERS && length + size <= MAX_LENGTH) {
      last.push(answer);
      length += size;
    } else {
      groups.push([answer]);
      length = size;
    }
  }
  return groups;
}

// Everything a person told, in short sentences.
export async function factsFrom(
  userId: string | null,
  languageName: string,
  answers: Answer[],
): Promise<Facts> {
  const found = await Promise.all(
    groupAnswers(answers).map(async (group) => {
      const { phrases, ...lists } = await askJson<Record<string, string[]>>(
        userId,
        "facts",
        factsSchema(group),
        factsMessages(languageName, answers[0], group),
      );
      return { facts: Object.values(lists).flat(), phrases };
    }),
  );
  return {
    facts: [...new Set(found.flatMap((f) => f.facts))],
    phrases: ownPhrases(found.flatMap((f) => f.phrases), answers).slice(0, 6),
  };
}
