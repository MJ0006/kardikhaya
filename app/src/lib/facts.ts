import type { Answer } from "./interview";
import {
  factsMessages,
  factsSchema,
  ownPhrases,
  sentencesOf,
  type Facts,
} from "./prompts/profile";
import { askJson, decideAll } from "./sarvam";

const MAX_ANSWERS = 3;
const MAX_LENGTH = 1_200;
// From here on, between 0 and 2, a line says something else. In the marked examples, 23 of 33 changed lines get more, and 33 of 36 right ones less.
const CHANGED = 0.9;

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

// changed: how much the fact differs from what was said, from 0 to 2.
type Line = { from: Answer; said: string; fact: string; changed: number };

const YES = ["No.", "Perhaps.", "Yes."];
const checksFor = (languageName: string) => [
  {
    check: "Does it claim something that the person did not say, or give one person's action, loss or wish to somebody else?",
    criteria: YES,
  },
  { check: "Did they say something that is not in the text that was told back, or that has become its opposite there? What they did not say at all does not count.", criteria: YES },
  { check: 'Is the person called "I", "he", "she" or "they" there instead of "you"?', criteria: YES },
  {
    check: "Is it told as something that is so, although they only want it or are afraid of it?",
    criteria: [
      "No, it is told as a wish or a fear, or it really is so.",
      "Not clear.",
      "Yes, a wish or a fear became a fact.",
    ],
  },
  {
    check: "Does it tell the person to do something, like an order or a duty?",
    criteria: [
      "No, it tells what they do, did, want, think or fear.",
      "Not clear.",
      'Yes, such as "you must" or "you have to".',
    ],
  },
  {
    check: `Is the text that was told back in ${languageName}? Names and single words from other languages do not count.`,
    criteria: ["Yes.", "Partly.", "No, it is in another language."],
  },
];

// Does a retold line say something else than the person? Our code cannot see that, Prism can.
export async function changesIn(
  userId: string | null,
  languageName: string,
  lines: Pick<Line, "from" | "said">[],
  told: string[],
): Promise<number[]> {
  const checks = checksFor(languageName);
  const scores = await decideAll(
    userId,
    { task: "Answers of a person are told back to them." },
    lines.flatMap(({ from, said }, i) =>
      checks.map(({ check, criteria }) => ({
        question: `They were asked: "${from.question}" The person said: "${said}" This was told back to them, with "you" for the person: "${told[i]}" ${check}`,
        criteria,
      })),
    ),
  );
  return lines.map((_, i) =>
    Math.max(...scores.slice(checks.length * i, checks.length * (i + 1))),
  );
}

// Tells the lines back that are not right yet, and keeps the best version of each.
async function tellBack(
  userId: string | null,
  languageName: string,
  first: Answer,
  lines: Line[],
): Promise<string[]> {
  const open = lines.filter((line) => line.changed >= CHANGED);
  const got = await askJson<Record<string, string> & { phrases: string[] }>(
    userId,
    "facts",
    factsSchema(open.length),
    factsMessages(
      languageName,
      first,
      [...new Set(open.map((line) => line.from))],
      open.map((line) => line.said),
    ),
  );
  const told = open.map((_, i) => got[`line_${i + 1}`]);
  let changes = told.map(() => 0);
  try {
    changes = await changesIn(userId, languageName, open, told);
  } catch (error) {
    // Without the check, the lines count as they are.
    console.error(error);
  }
  open.forEach((line, i) => {
    if (changes[i] >= line.changed) return;
    line.fact = told[i];
    line.changed = changes[i];
  });
  return got.phrases;
}

// Everything a person told, sentence by sentence.
export async function factsFrom(
  userId: string | null,
  languageName: string,
  answers: Answer[],
): Promise<Facts> {
  const groups = groupAnswers(answers.filter((a) => a.notes ?? a.answer)).map((group) =>
    group.flatMap((from) =>
      sentencesOf(from.notes ?? from.answer ?? "").map(
        (said): Line => ({ from, said, fact: "", changed: Infinity }),
      ),
    ),
  );
  const phrases = await Promise.all(
    groups.map((lines) => tellBack(userId, languageName, answers[0], lines)),
  );
  try {
    for (let turn = 1; turn <= 2; turn++) {
      // One call for all groups, because everybody shares 60 calls a minute.
      const again = groups.filter((lines) => lines.some((l) => l.changed >= CHANGED)).flat();
      if (again.length === 0) break;
      await tellBack(userId, languageName, answers[0], again);
    }
  } catch (error) {
    console.error(error);
  }
  const facts = new Map<string, string[]>();
  for (const { from, said, fact, changed } of groups.flat()) {
    // What is still wrong stays in the words of the person. A few words need their question.
    const told =
      changed < CHANGED ? fact : said.length < 40 ? `${from.question} “${said}”` : `“${said}”`;
    if (told.trim()) facts.set(told, [...(facts.get(told) ?? []), said]);
  }
  return {
    facts: [...facts.keys()],
    said: [...facts.values()].map((sentences) => sentences.join("\n")),
    phrases: ownPhrases(phrases.flat(), answers).slice(0, 6),
  };
}
