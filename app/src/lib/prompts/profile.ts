import type { SarvamAI } from "sarvamai";
import type { Answer } from "../interview";
import { system } from "./common";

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

// What the model writes. The labels let the code sort out what it mixes up.
export type RawProfile = Omit<Profile, "facts" | "phrases" | "projects" | "tried"> & {
  projects: (Project & { whose: "their own" | "somebody else's" })[];
  main_activity: Project;
  tried: { what: string; result: "did not work out" | "went well" | "still goes on" }[];
};

export type Profile = {
  // Everything they told. Profiles made before 26 December do not have it.
  facts?: string[];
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

export type Facts = { facts: string[]; phrases: string[] };

// One list for each answer, with a least and a most number of facts that grow with its length.
// Without the least the model often stops after one fact, and without the most it repeats what it knows.
export const factsSchema = (answers: Answer[]) => {
  const lists = answers.map((a, i) => {
    const length = (a.notes ?? a.answer ?? "").length;
    return [
      `answer_${i + 1}`,
      {
        type: "array",
        items: { type: "string" },
        minItems: Math.min(12, 1 + Math.floor(length / 90)),
        maxItems: 3 + Math.ceil(length / 50),
      },
    ];
  });
  return {
    type: "object",
    properties: {
      ...Object.fromEntries(lists),
      phrases: { type: "array", items: { type: "string" }, maxItems: 4 },
    },
    required: [...lists.map(([name]) => name), "phrases"],
    additionalProperties: false,
  };
};

// The first of two steps. In one step, a part of what people told was lost or turned around.
export function factsMessages(
  languageName: string,
  first: Answer,
  answers: Answer[],
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<who_they_are>
${first.notes ?? first.answer}
</who_they_are>
<answers>
${answers.map((a, i) => `answer_${i + 1}\nQ: ${a.question}\nA: ${a.notes ?? a.answer}`).join("\n\n")}
</answers>

Write down everything this person told in <answers>, so that nothing gets lost. A profile will be made from your list, without the answers. <who_they_are> only tells you whom you speak to.
- answer_1 and the others: what that one answer tells, from its first sentence to its last. One short sentence for each thing: what they do, use, know and do not know, what they made, earned, lost or saved, with every number, name, price and date, who comes to them and for what, what they tried and what came of it, what they fear, want and enjoy. Each thing once. Leave out what makes no sense, and never write that something is unknown.
  Speak to them with the polite "you" in every sentence, never as he, she, they, "the person" or with their name. Where the language marks gender, use the forms that they use about themselves.
  Keep exactly who did what to whom, and what came before what. Whoever took something out before a loss did not lose it: say that they saved it, and how they knew. When others ask them for help, they are the one who helps.
  Put the reason and the result into the same sentence when they told both.
- phrases: up to 4 pieces of 3 to 12 words, copied letter by letter from the A: lines, that sound most like them and make sense alone. Keep their exact spelling and alphabet, even where they mix two alphabets. Do not translate, rewrite, or add quotes or ellipses.
The answers may be typed in the letters of another language. Write the facts in ${languageName} and in the ${languageName} alphabet. Only phrases keep their spelling.`,
    },
  ];
}

export const profileSchema = {
  type: "object",
  properties: {
    first_name: { type: "string" },
    summary: { type: "string" },
    main_activity: {
      type: "object",
      properties: {
        name: { type: "string" },
        for_whom: { type: "string" },
        experience: { type: "string" },
      },
      required: ["name", "for_whom", "experience"],
      additionalProperties: false,
    },
    projects: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          whose: { type: "string", enum: ["their own", "somebody else's"] },
          for_whom: { type: "string" },
          experience: { type: "string" },
        },
        required: ["name", "whose", "for_whom", "experience"],
        additionalProperties: false,
      },
    },
    known: { type: "array", items: { type: "string" }, maxItems: 6 },
    gaps: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
    tried: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          what: { type: "string" },
          result: {
            type: "string",
            enum: ["did not work out", "went well", "still goes on"],
          },
        },
        required: ["what", "result"],
        additionalProperties: false,
      },
    },
    interests: { type: "array", items: { type: "string" }, maxItems: 5 },
    goal: { type: "string" },
    skill_focus: { type: "string" },
    brand: {
      type: "string",
      enum: ["personal", "company", "both", "none"],
    },
  },
  required: [
    "first_name",
    "summary",
    "main_activity",
    "projects",
    "known",
    "gaps",
    "tried",
    "interests",
    "goal",
    "skill_focus",
    "brand",
  ],
  additionalProperties: false,
};

export function profileMessages(
  languageName: string,
  facts: string[],
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<facts>
${facts.join("\n")}
</facts>

Build a profile of this person using only <facts>. There, "you" is this person.
- first_name: the name they call themselves. Empty string if they did not say one.
- brand: personal, company, both, or none. Write none when they did not say what people should know them by.
- summary: 3 to 6 sentences: who they are, what they do, what they are proud of or did well, what others come to them for, and what they want.
- main_activity: the one thing they spend most of their time on. name: 2 to 6 words that say what they do, never the name of an app or a company. for_whom: who already gets something from it, such as friends who ask them, or they themselves. experience: as in projects, with everything they use for it.
- projects: go through all facts and list every site, product, service or shop they talk about, up to 5, each with a name of 2 to 6 words and for_whom, the people who read, use or buy it. A site for one group and a service for another are two projects, even when they use the same skill for both. Never put two groups into one for_whom. What they only want to learn or find interesting is not a project. An empty list when there is none.
  whose: "their own" only when they made it, run it or are paid for it. An app, exchange, website or company that they only use is "somebody else's".
  experience: what really happened in this project, in 2 to 8 full sentences, with every number (hours, prices, dates, results) and what people said, when they told it. Include offers, mistakes and bad days. Everything they told goes into the project it belongs to, and nothing into two. Never write that something was not said.
- known: 3 to 6 things they can already do, each in 3 to 10 of your own words. Never put a gap, a wish or half a sentence here.
- gaps: 2 to 4 things they cannot do yet or are afraid of, each in 3 to 12 of your own words.
- tried: up to 5 things they once did for their goal, the ones that disappointed them first: something they deleted, stopped, gave up, were ashamed of, got no answer to, or that broke down half way. Look at every fact. An empty list only when they told no such thing.
  what: one short sentence about what they did, where, and what came of it.
  result: "did not work out" when they deleted or stopped it, got nothing or too little for it, or it went wrong, also when they learned from it. "went well" when they earned, saved or protected something with it. "still goes on" when they do it today.
  What they have not sent, started or finished yet does not belong here.
Write the profile in ${languageName} and in the ${languageName} alphabet.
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
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<profile>
${JSON.stringify(profile)}
</profile>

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

// Puts the parts together, and drops what the labels rule out.
export function toProfile(raw: RawProfile, { facts, phrases }: Facts): Profile {
  const { main_activity, projects, tried, ...rest } = raw;
  const own = projects
    .filter((p) => p.whose === "their own")
    .map(({ name, for_whom, experience }) => ({ name, for_whom, experience }));
  return {
    ...rest,
    facts,
    phrases,
    projects: own.length > 0 ? own.slice(0, 4) : [main_activity],
    tried: tried.filter((t) => t.result === "did not work out").map((t) => t.what),
  };
}

// What the person corrected counts more than what the app wrote.
export function withEdits(
  profile: Profile,
  edits: { skill_edit: string | null; goal_edit: string | null },
): Profile {
  return {
    ...profile,
    skill_focus: edits.skill_edit ?? profile.skill_focus,
    goal: edits.goal_edit ?? profile.goal,
  };
}

// The model also "quotes" our questions, translations and the same words twice.
export function ownPhrases(phrases: string[], answers: Answer[]): string[] {
  return [...new Set(phrases)].filter((phrase) =>
    answers.some((a) => a.answer?.includes(phrase)),
  );
}
