import type { SarvamAI } from "sarvamai";
import type { Answer } from "../interview";
import { formatAnswers, system } from "./common";

export type TopicsResult = {
  topics: string[];
  heard: string;
};

export const topicsSchema = {
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 3,
    },
    heard: { type: "string" },
  },
  required: ["topics", "heard"],
  additionalProperties: false,
};

export function topicsMessages(
  languageName: string,
  basics: Answer[],
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<answers>
${formatAnswers(basics)}
</answers>

Pick 1 to 3 topics this person most wants to learn or be known for.
Each topic must be 2 to 5 words, as narrow as their own words allow: "sourdough in a humid kitchen", not "baking".
For heard, write one sentence telling them what you understood, with one concrete detail they gave.`,
    },
  ];
}

export type DepthQuestionResult = {
  question: string;
};

export const depthQuestionSchema = {
  type: "object",
  properties: {
    question: { type: "string" },
  },
  required: ["question"],
  additionalProperties: false,
};

const LEVEL_GUIDE: Record<number, string> = {
  1: "Level 1: ask what they already do or know.",
  2: "Level 2: ask how they handled a real case.",
  3: "Level 3: ask about a hard choice or problem that only experience can explain.",
};

export function depthQuestionMessages(
  languageName: string,
  topic: string,
  level: number,
  basics: Answer[],
  earlier: Answer[],
): SarvamAI.ChatCompletionRequestMessage[] {
  const earlierBlock =
    earlier.length > 0 ? formatAnswers(earlier) : "(none yet)";
  return [
    system(languageName),
    {
      role: "user",
      content: `<topic>${topic}</topic>
<level>${level}</level>
<basics>
${formatAnswers(basics)}
</basics>
<earlier>
${earlierBlock}
</earlier>

${LEVEL_GUIDE[level] ?? LEVEL_GUIDE[1]}
Write one question of at most 30 words that follows on from their last answer and can be answered by talking. Ask what they did, not a quiz.`,
    },
  ];
}

export type WeakPointsResult = {
  heard: string;
  weak_points: string[];
  questions: string[];
};

export const weakPointsSchema = {
  type: "object",
  properties: {
    heard: { type: "string" },
    weak_points: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 3,
    },
    questions: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 3,
    },
  },
  required: ["heard", "weak_points", "questions"],
  additionalProperties: false,
};

export function weakPointsMessages(
  languageName: string,
  answers: Answer[],
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<answers>
${formatAnswers(answers)}
</answers>

Find 1 to 3 weak points from all their answers. A weak point is something they avoid, contradict, or say they cannot do, that stands between them and what they want. Say each one kindly and concretely.
Write one question for each weak point, in the same order, so weak_points and questions have the same length.
For heard, write one short sentence telling them what you understood.`,
    },
  ];
}

export function depthQuestion(topic: string): string {
  return `How much does this answer show that the person knows about "${topic}"?`;
}

export const depthCriteria: string[] = [
  "0 no knowledge or no real answer",
  "1 basic: knows the words or the first steps",
  "2 working: has done it and explains how",
  "3 advanced: explains trade-offs, mistakes or exceptions from experience",
];
