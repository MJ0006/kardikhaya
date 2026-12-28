import { createHash } from "node:crypto";
import { SarvamAIError } from "sarvamai";
import { HttpError } from "./http";
import { system } from "./prompts/common";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import { askJson } from "./sarvam";

// A started minute costs 3.50 rupees, and the coach in Sarvam's settings ends every talk before the fourth.
export const TALK_RUPEES = 10.5;

const SARVAM = "https://apps.sarvam.ai/api";
const ADDRESS_TRIES = 4;
const ADDRESS_WAIT_MS = 3_000;
const WORDS_TRIES = 8;
const WORDS_WAIT_MS = 2_500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// learned: their own words.
export type Checkin = { talk: string; at: string; learned: string };

export type TalkLine = { role: string; content: string };

// Without its names in the settings there is no coach, and the page does not offer one.
export const hasCoach = () =>
  Boolean(process.env.COACH_API_KEY && process.env.COACH_ORG && process.env.COACH_WORKSPACE && process.env.COACH_APP);

// What the coach knows about the day.
export function coachFacts(topic: Topic, lesson: Lesson) {
  return {
    topic: topic.title,
    // The coach reads this aloud and goes on with a question.
    task: /[.!?।]$/.test(lesson.task) ? lesson.task : `${lesson.task}.`,
    done_when: lesson.done_when,
    steps: lesson.steps.map((step, i) => `${i + 1}. ${step}`).join(" "),
    lesson: lesson.parts
      ? lesson.parts.map(({ title, teach }) => `${title}: ${teach}`).join(" ")
      : lesson.paragraphs.join(" "),
  };
}

// Sarvam keeps the talk under this name. It says nothing about who the person is.
export const talkerOf = (userId: string, n: number) => `${userId}-${n}`;

// Is this the number of a talk of this person about this day? The second part of the number is made from the name above.
export function isTalkOf(talk: string, talker: string): boolean {
  const hash = createHash("sha256").update(talker).digest("hex").slice(0, 8);
  return /^\d{8}\/[0-9a-f]{8}-\d\d:\d\d:\d\d-[a-z0-9]{1,40}$/.test(talk) && talk.slice(9, 17) === hash;
}

const ask = (path: string) =>
  fetch(`${SARVAM}/${path}`, {
    headers: { "X-API-Key": process.env.COACH_API_KEY ?? "" },
    signal: AbortSignal.timeout(10_000),
  });

// An address for one talk. The browser gets this, and never the key.
export async function talkAddress(): Promise<{ url: string; reference_id: string }> {
  const { COACH_ORG, COACH_WORKSPACE, COACH_APP } = process.env;
  for (let time = 1; ; time++) {
    const res = await ask(
      `app-runtime/orgs/${COACH_ORG}/workspaces/${COACH_WORKSPACE}/apps/${COACH_APP}/url?interaction_type=call`,
    );
    if (res.ok) {
      const { url, reference_id } = (await res.json()) as { url?: string; reference_id?: string };
      if (!url || !reference_id) throw new Error("Sarvam gave no address for the talk");
      return { url, reference_id };
    }
    // All visitors together have 4 talks at once and 20 starts a minute.
    if (res.status !== 429) throw new SarvamAIError({ statusCode: res.status, message: "No address for the talk" });
    if (time === ADDRESS_TRIES) throw new HttpError(503);
    await sleep(ADDRESS_WAIT_MS);
  }
}

// What was said. Sarvam has it a moment after the talk.
export async function talkLines(talk: string): Promise<TalkLine[]> {
  const { COACH_ORG, COACH_WORKSPACE, COACH_APP } = process.env;
  for (let time = 1; ; time++) {
    const res = await ask(`analytics/v1/${COACH_ORG}/${COACH_WORKSPACE}/${COACH_APP}/transcripts/${talk}`);
    if (!res.ok) throw new SarvamAIError({ statusCode: res.status, message: "No words of the talk" });
    const { messages } = (await res.json()) as { messages?: TalkLine[] };
    if (messages?.length) return messages;
    if (time === WORDS_TRIES) throw new Error("The words of the talk did not come");
    await sleep(WORDS_WAIT_MS);
  }
}

// The answers that say what they learned, word for word. The model only gives their numbers.
export async function whatTheyLearned(
  userId: string | null,
  lines: TalkLine[],
): Promise<string | null> {
  const said = lines.filter(
    ({ role, content }) => (role === "user" || role === "assistant") && content.trim() !== "",
  );
  const answers = said.filter((line) => line.role === "user");
  if (answers.length === 0) return null;
  const talk = said
    .map((line) =>
      line.role === "user"
        ? `[${answers.indexOf(line) + 1}] Person: ${line.content.trim()}`
        : `Coach: ${line.content}`,
    )
    .join("\n");
  const { numbers } = await askJson<{ numbers: number[] }>(
    userId,
    "learned",
    {
      type: "object",
      properties: { numbers: { type: "array", items: { type: "integer" } } },
      required: ["numbers"],
      additionalProperties: false,
    },
    [
      system("English"),
      {
        role: "user",
        content: `A coach talked with a person about the task of today.\n<talk>\n${talk}\n</talk>\n\nnumbers: the numbers of the answers in which the person says what they learned, understood, or will do in another way from now on. An answer counts when somebody who reads only this answer knows what was learned. Answers about how the task went, questions, greetings and general praise stay out. The list is empty when no answer counts.`,
      },
    ],
  );
  const learned = answers.filter((_, i) => numbers.includes(i + 1)).map((line) => line.content.trim());
  return learned.length > 0 ? learned.join(" ") : null;
}
