import type { SarvamAI } from "sarvamai";
import type { Answer } from "../interview";
import { formatAnswers, system, textIn } from "./common";

export type TopicsResult = {
  topics: string[];
  heard: string;
};

export const topicsSchema = (languageName: string) => ({
  type: "object",
  properties: {
    topics: {
      type: "array",
      items: textIn(languageName),
      minItems: 1,
      maxItems: 3,
    },
    heard: textIn(languageName),
  },
  required: ["topics", "heard"],
  additionalProperties: false,
});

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

Pick 1 to 3 topics to work on with this person. Look first at what they struggle with and what they want to reach, and only then at the fields they list.
Each topic is 3 to 7 words and names one concrete thing to get better at, in their own situation: for a baker "sourdough in a humid kitchen", not "baking"; for a bus driver "calming angry passengers in the evening", not "communication". These two only show how narrow a topic is: take nothing from them. The name of a whole field, such as "marketing" or "programming", is never a topic. Write the topics in ${languageName} too, the way this person talks.
The topics must not overlap: an answer about one must not also answer another. Two good topics are better than three that overlap.
For heard, write one sentence telling them what you understood, with one concrete detail they gave.`,
    },
  ];
}

export type DepthQuestionResult = {
  question: string;
};

export const depthQuestionSchema = (languageName: string) => ({
  type: "object",
  properties: {
    question: textIn(languageName),
  },
  required: ["question"],
  additionalProperties: false,
});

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
Write one question in ${languageName}, of at most 30 words, about exactly this topic: "${topic}". Someone who reads only your question must be able to guess the topic. If the topic is about selling, explaining or showing work, ask about the selling, explaining or showing, not about the work itself.
If they already answered a question on this topic, follow on from that answer. It must be easy to answer by talking. Ask what they did, not a quiz.
Never assume that something happened which they did not say. If they have not done it yet, ask what they would do first, or what stops them.
<earlier> also holds questions about other topics. Never ask again what is asked or answered there.`,
    },
  ];
}

export type WeakPointsResult = {
  heard: string;
  weak_points: string[];
  // Only makes the model check first whether the person has done it at all.
  tried: ("yes" | "no")[];
  questions: string[];
};

export const weakPointsSchema = (languageName: string) => ({
  type: "object",
  properties: {
    heard: textIn(languageName),
    weak_points: {
      type: "array",
      items: textIn(languageName),
      minItems: 1,
      maxItems: 3,
    },
    tried: {
      type: "array",
      items: { type: "string", enum: ["yes", "no"] },
      minItems: 1,
      maxItems: 3,
    },
    questions: {
      type: "array",
      items: textIn(languageName),
      minItems: 1,
      maxItems: 3,
    },
  },
  required: ["heard", "weak_points", "tried", "questions"],
  additionalProperties: false,
});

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

Find 1 to 3 weak points from all their answers. A weak point is something they avoid, contradict, or say they cannot do, that stands between them and what they want. Something they never did and never wanted is not a weak point. Say each one kindly and concretely.
For tried, write "yes" for a weak point only when they told you about one time they did it, otherwise "no".
Write one question in ${languageName} for each weak point, in the same order. weak_points, tried and questions have the same length.
- tried is "yes": ask about that one time: what they said or did, or what happened then.
- tried is "no": they have never done it, so do not ask what happened or what they did. Ask what makes it hard to start, what they fear, or what they have seen others do.
Use a detail they gave. At most 25 words, easy to answer from memory by talking. Start each question in a different way.
Never ask them for a solution, an idea, a plan or a text: they do not have it yet, and teaching it is your job later. Never ask again what they already answered.
For heard, write one short sentence telling them what you understood.`,
    },
  ];
}

export function depthQuestion(topic: string): string {
  return `How much does this answer show that the person knows about "${topic}"?`;
}

export const depthCriteria: string[] = [
  "0 no knowledge, no real answer, or has not done it yet",
  "1 basic: knows the words or the first steps",
  "2 working: has done it and explains how",
  "3 advanced: explains trade-offs, mistakes or exceptions from experience",
];

const FOLLOW_UP_ABOUT: Record<string, string[]> = {
  basics: [
    "what they do on an ordinary day there",
    "one time they used this to help somebody or to solve something",
    "what happened the last time this was difficult",
  ],
  direction: [
    "what they have already tried for this, and where they stopped",
    "",
    "one person like this whom they know, and what is hard for that person",
    "what was different in their life afterwards",
  ],
};

// Uses depthQuestionSchema: the answer is one question. index is the one from next().
export function followUpMessages(
  languageName: string,
  last: Answer,
  index: number,
  answers: Answer[],
): SarvamAI.ChatCompletionRequestMessage[] {
  const about =
    last.round === "open"
      ? last.follows
        ? "something they started and then stopped, or that did not work, and how far they got"
        : "something they made or did without being paid, for themselves, family or neighbours"
      : last.round === "depth"
        ? `one small part of <question> that is easy to remember, such as the last time they did it`
        : FOLLOW_UP_ABOUT[last.round][index];
  return [
    system(languageName),
    {
      role: "user",
      content: `<known>
${formatAnswers(answers.filter((a) => a.n !== last.n))}
</known>
<question>${last.question}</question>
<short_answer>${last.notes ?? last.answer}</short_answer>

The person answered <question> in a few words. Ask one small question more, in ${languageName}, so that they tell what they would leave out.
Ask about: ${about}.
It must follow on from <short_answer>, not from anything in <known>. <known> is only there so that you never ask for the same thing twice.
One sentence of at most 20 words with one question mark. Start with the question itself: do not repeat their answer first.
If they say that they know or do nothing, or do not understand the question, ask instead what family or friends ask them to do.
If they point to a website, a file or another person, ask instead for the most important part of it, in their own words.
Never assume that something happened which they did not say. Never ask for a solution or a plan.`,
    },
  ];
}
