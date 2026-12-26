import type { SarvamAI } from "sarvamai";
import type { Answer } from "../interview";
import { formatAnswers, system } from "./common";

export type BrandType = "personal" | "company" | "both" | "none";

// Things for different people stay apart, so that no lesson mixes them.
export type Project = {
  name: string;
  for_whom: string;
  // One text: with a list inside the list, the model sometimes put all projects into one.
  experience: string;
};

// The people stand next to the name, so that the model has them in mind.
export function projectLabel(project: Project): string {
  return `${project.name}, for ${project.for_whom}`;
}

export type Profile = {
  first_name: string;
  summary: string;
  projects: Project[];
  known: string[];
  gaps: string[];
  tried: string[];
  interests: string[];
  goal: string;
  skill_focus: string;
  brand: BrandType;
  phrases: string[];
};

export const profileSchema = {
  type: "object",
  properties: {
    first_name: { type: "string" },
    summary: { type: "string" },
    projects: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          for_whom: { type: "string" },
          experience: { type: "string" },
        },
        required: ["name", "for_whom", "experience"],
        additionalProperties: false,
      },
    },
    known: { type: "array", items: { type: "string" }, maxItems: 6 },
    gaps: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
    tried: { type: "array", items: { type: "string" }, maxItems: 4 },
    interests: { type: "array", items: { type: "string" }, maxItems: 5 },
    goal: { type: "string" },
    skill_focus: { type: "string" },
    brand: {
      type: "string",
      enum: ["personal", "company", "both", "none"],
    },
    phrases: {
      type: "array",
      items: { type: "string" },
      minItems: 5,
      maxItems: 5,
    },
  },
  required: [
    "first_name",
    "summary",
    "projects",
    "known",
    "gaps",
    "tried",
    "interests",
    "goal",
    "skill_focus",
    "brand",
    "phrases",
  ],
  additionalProperties: false,
};

export function profileMessages(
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

Build a profile of this person using only facts from <answers>.
- first_name: the name they call themselves. Empty string if they did not say one.
- brand: personal, company, both, or none. Write none when they did not say what people should know them by.
- projects: go through all answers and list every site, product, service or shop they talk about, up to 4, each with a name of 2 to 6 words and for_whom, the people who read, use or buy it. A site for one group and a service for another are two projects, even when they use the same skill for both. Never put two groups into one for_whom. What they only want to learn or find interesting is not a project. Someone without a project of their own gets one entry for what they study or want to learn.
  experience: what really happened in this project, in 2 to 8 full sentences, with every number (hours, prices, dates, results) and what people said, when they told it. Include offers, mistakes and bad days. Everything they told goes into the project it belongs to, and nothing into two. Never write that something was not said.
- known: 3 to 6 things they can already do, each in 3 to 10 of your own words. Never put a gap, a wish or half a sentence here.
- gaps: 2 to 4 things they cannot do yet or are afraid of, each in 3 to 12 of your own words.
- tried: up to 4 things they really did that brought nothing or too little, or that they gave up, each in one short sentence: what they did, where, and what came of it. Look in every answer, also inside sentences about something else. What they have not sent, started or finished yet does not belong here. An empty list when they told no such thing.
- phrases: 5 pieces of 3 to 12 words, copied letter by letter from the A: lines, that sound most like them. Keep their exact spelling and alphabet, even where they mix two alphabets. Do not translate, rewrite, or add quotes or ellipses.
The answers may be typed in the letters of another language. Write the profile in ${languageName} and in the ${languageName} alphabet. Only phrases keep their spelling.
This person reads the profile. In summary, experience, known, gaps, tried and goal, speak to them as "you", not with their name and never as he, she or they. Where the language marks gender, use the forms that they use about themselves.`,
    },
  ];
}

export type Pillar = {
  name: string;
  subtopics: string[];
};

export type BrandMap = {
  who_you_help: string;
  point_a: string;
  point_b: string;
  one_line: string;
  pillars: Pillar[];
  next_steps: string[];
  trend_phrase: string;
};

export const mapSchema = {
  type: "object",
  properties: {
    who_you_help: { type: "string" },
    point_a: { type: "string" },
    point_b: { type: "string" },
    one_line: { type: "string" },
    pillars: {
      type: "array",
      minItems: 2,
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          subtopics: {
            type: "array",
            items: { type: "string" },
            minItems: 2,
            maxItems: 3,
          },
        },
        required: ["name", "subtopics"],
        additionalProperties: false,
      },
    },
    next_steps: {
      type: "array",
      items: { type: "string" },
      minItems: 3,
      maxItems: 5,
    },
    // Without the pattern it often comes back in another alphabet, and the web search needs English.
    trend_phrase: { type: "string", pattern: "^[A-Za-z0-9 ]{10,80}$" },
  },
  required: [
    "who_you_help",
    "point_a",
    "point_b",
    "one_line",
    "pillars",
    "next_steps",
    "trend_phrase",
  ],
  additionalProperties: false,
};

export function mapMessages(
  languageName: string,
  profile: Profile,
  answers: Answer[],
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<profile>
${JSON.stringify(profile)}
</profile>
<answers>
${formatAnswers(answers)}
</answers>

Build a map for this person following these 5 rules:
1. Student, not expert: share what they are learning; claim no results they do not have.
2. Point A to point B: point_a is that person's day now, point_b is where this person can really take them.
3. Help your past self: the easiest person to help is who they were one to three steps ago.
4. Three brand questions: who they can help most and what that life is like now; what changed their own life most; how they can help others do the same.
5. One lens: every topic serves their mission, so the map fits only this person.

Field rules:
- This person reads the map. Speak to them as "you", not with their name and never as he, she or they. Where the language marks gender, use the forms that they use about themselves. Never repeat the rules above.
- who_you_help: one group of other people, the one their goal is about. The projects in the profile are for different people: never join two groups, and never offer the material of one project to the people of another.
- one_line: ties it together in at most 20 words.
- pillars: 2 to 3 main topics, named so narrowly that they would not fit a stranger, each with 2 to 3 specific subtopics.
- next_steps: 3 to 5 steps starting with something they can do this week.
- trend_phrase: a web search for what is being discussed in their niche now, 3 to 7 words. In English.`,
    },
  ];
}

// The model also "quotes" our questions, translations and the same words twice.
export function ownPhrases(phrases: string[], answers: Answer[]): string[] {
  return [...new Set(phrases)].filter((phrase) =>
    answers.some((a) => a.answer?.includes(phrase)),
  );
}
