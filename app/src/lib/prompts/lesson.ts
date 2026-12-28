import type { SarvamAI } from "sarvamai";
import { hasOtherLetters, hasOwnLetters, type LanguageCode } from "../languages";
import { system } from "./common";
import type { Topic } from "./ideas";
import type { Profile } from "./profile";
import type { Part } from "./teach";

export type SubmitAs = "text" | "voice" | "link" | "image" | "document";
export type RecordHow = "camera" | "screen" | "hands";

export type Lesson = {
  // The second one is the method. In lessons since 28 December it is also there in parts.
  paragraphs: string[];
  parts?: Part[];
  // How it brings them closer to their goal.
  goal_link?: string;
  steps: string[];
  task: string;
  minutes: number;
  done_when: string;
  submit_as: SubmitAs[];
  record: { how: RecordHow; what: string }[];
  // Set by our own code, not by the model: the page then shows a fixed warning.
  about_investing?: boolean;
  // The same for amounts, because the model cannot be told to mark the ones it made up without repeating that to the reader.
  about_price?: boolean;
  // Also set by our own code, so that a lesson can be written again after a change of language.
  language?: LanguageCode;
  // How many of their sentences were out of the profile when it was written.
  removed?: number;
};

// What the model fills in. The five texts of the lesson have names, because a list of five with a number of words came back stretched.
export type RawLesson = {
  opening: string;
  why: string;
  // Only in a lesson about a price.
  made_of?: string;
  sum?: string;
  example: string;
  mistake: string;
  today: string;
} & Pick<Lesson, "steps" | "task" | "minutes" | "done_when" | "submit_as" | "record">;

const text = { type: "string" };
// No gaps such as [number]. A length limit in here makes the model hang.
const paragraph = { type: "string", pattern: "^[^\\[\\]]+$" };

export function isAboutPrice(topic: Topic): boolean {
  // Both, because "how to price an API" was searched as "ask 3 rival APIs".
  return /\b(pric|cost|charg|rates?\b|fees?\b)/i.test(`${topic.title} ${topic.search_phrase}`);
}

// Hours times the price of one hour, plus the rest. Left free, 5 of 8 added the hours themselves to the money: "15 + 3 = 18".
// The numbers are short, because the model filled a free one with zeros without end.
const HOURS_SUM =
  "^[1-9][0-9]? x [1-9][0-9]?[0-9]?[0-9]? [+] [0-9][0-9]?[0-9]?[0-9]? = [1-9][0-9]?[0-9]?[0-9]?[0-9]?[0-9]?$";

const isAboutHours = (topic: Topic) => /\bhours?\b/i.test(`${topic.title} ${topic.learn}`);

export function lessonSchema(topic: Topic) {
  const properties = {
    // Filled in first, so that the lesson leads to one task. Written after the method, it asked for the whole method at once: a list, 5 emails and a spreadsheet.
    // Not in a lesson about a price, whose task was always small: 6 of 10 examples then added hours to money.
    ...(!isAboutPrice(topic) && { task: text }),
    opening: paragraph,
    why: paragraph,
    // Filled in before the example, and in digits, so that our own code can count again.
    ...(isAboutPrice(topic) && {
      made_of: text,
      sum: {
        type: "string",
        pattern: isAboutHours(topic) ? HOURS_SUM : "^[0-9]+( [x+-] [0-9]+)* = [0-9]+$",
      },
    }),
    example: paragraph,
    mistake: paragraph,
    today: paragraph,
    steps: { type: "array", items: text, minItems: 3, maxItems: 5 },
    // When it stands above already, it keeps that place.
    task: text,
    minutes: { type: "integer", minimum: 15, maximum: 120 },
    done_when: text,
    submit_as: {
      type: "array",
      items: { type: "string", enum: ["text", "voice", "link", "image", "document"] },
      minItems: 1,
    },
    record: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          how: { type: "string", enum: ["camera", "screen", "hands"] },
          what: text,
        },
        required: ["how", "what"],
        additionalProperties: false,
      },
    },
  };
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

const numbersIn = (text: string): string[] =>
  text.replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) ?? [];

// Does the calculation hold, and is its result the one in the example? "3 x 500 + 200 = 1700"
export function addsUp(sum: string, example: string): boolean {
  const [left, result] = sum.split(" = ");
  const told = numbersIn(example);
  const terms = left.replaceAll(" - ", " + -").split(" + ");
  // An amount that comes from nowhere hid a wrong price: 5 hours at 500 an hour became "1000 + 30". A product explains itself.
  const explained = terms
    .filter((term) => !term.includes(" x "))
    .map((term) => term.replace("-", ""))
    .every((n) => n === "0" || n === "1" || told.includes(n));
  const total = terms
    .map((product) => product.split(" x ").reduce((all, n) => all * Number(n), 1))
    .reduce((all, n) => all + n, 0);
  return explained && total === Number(result) && told.includes(result);
}

// The model likes to leave out a number, such as the price of one hour. Then the calculation itself follows.
export function withSum(sum: string, example: string): string {
  const told = numbersIn(example);
  const complete = numbersIn(sum).every((n) => n === "0" || n === "1" || told.includes(n));
  return complete ? example : `${example} ${sum}`;
}

export function toLesson(raw: RawLesson, method: string[]): Lesson {
  const { opening, why, sum, mistake, today, steps, task, minutes, done_when, submit_as, record } = raw;
  const example = sum ? withSum(sum, raw.example) : raw.example;
  return {
    // The last part is sometimes the same as why.
    paragraphs: [opening, [...new Set([...method, why])].join(" "), example, mistake, today],
    steps,
    task,
    minutes,
    done_when,
    submit_as,
    record,
  };
}

// An example that is only the method once more: half of its sentences stand there already.
export function repeats(example: string, method: string[]): boolean {
  const sentences = (text: string) => text.split(/(?<=[.!?।॥])\s+/).map((s) => s.trim().toLowerCase());
  const known = new Set(method.flatMap(sentences));
  const told = sentences(example);
  return told.filter((sentence) => known.has(sentence)).length * 2 >= told.length;
}

// 1 lesson in 24 came in Hindi for somebody who had chosen English, and one said "made_of: material 250".
export function isMixedUp(
  languageName: string,
  { paragraphs, steps, task, done_when }: Pick<Lesson, "paragraphs" | "steps" | "task" | "done_when">,
): boolean {
  return isInWrongLanguage(languageName, [...paragraphs, task], [...steps, done_when]);
}

// Short texts, such as a name or a number, may have no letters of the language at all.
export function isInWrongLanguage(languageName: string, long: string[], short: string[]): boolean {
  const all = [...long, ...short].join("\n");
  return (
    hasOtherLetters(languageName, all) ||
    long.some((text) => !hasOwnLetters(languageName, text)) ||
    /\b(made_of|done_when|submit_as|for_whom|last_feedback)\b|<\/?(idea|person|project|method|learn|source_\d)>/.test(all)
  );
}

export const INVESTING_RULES = `
This lesson is about investing, and people can lose their money. Teach how to look at an investment and check it, never which one to choose. Coins, funds, shares and projects may be named as something to take a look at, never as a good one, a pick or a tip. Never tell anybody to put money in, to buy or to start a payment, and name no amount to invest. The task, the steps and done_when are only about checking and writing down what was found. Whatever they show to others says what they checked, not what to buy.`;

export function lessonMessages(
  languageName: string,
  topic: Topic,
  profile: Profile,
  method: string[],
  lastFeedback: string | null,
  aboutInvesting: boolean,
): SarvamAI.ChatCompletionRequestMessage[] {
  // The lesson only sees the project of its idea, so it cannot borrow from another one.
  const { summary, known, goal, phrases } = profile;
  const { about, ...rest } = topic;
  // A topic from another part of life. The rest of the profile would only pull the lesson away from it.
  const alone = about.experience === "";
  const idea = alone ? { learn: rest.learn, title: rest.title } : rest;
  const investingRules = aboutInvesting ? INVESTING_RULES : "";
  const opening = alone
    ? "what they will be able to do after this lesson, and what they need for it."
    : "one real moment from <project> that belongs to this idea, and what this method could change about it.";
  const example = alone
    ? "the method done once from start to finish on an everyday example."
    : isAboutPrice(topic)
      ? `the method done once from start to finish on their own work from <project>, for ${about.for_whom}.`
      : `the method done once on their own work from <project>, for ${about.for_whom}, up to the finished result. What one writes or says in it stands there word for word.`;
  const price = isAboutPrice(topic);
  const oneTask = price
    ? ""
    : `- task: one thing that they make or do today with this method on their own real work, and that leaves something they can show. They can finish it alone in about 30 minutes. 1 short sentence with one verb.
`;
  const work = price
    ? `- steps: 3 to 5 steps for the task, without numbers in front.
- task: one task on their own real work that uses this method and leaves something they can show.`
    : "- steps: 3 to 5 steps that they do themselves today, without numbers in front. The last one finishes the task.";
  const done = price
    ? "what they have in front of them when the task is done."
    : "what they see in front of them the moment they finish their own last step, before anybody has answered. 1 sentence.";
  const sum = price
    ? `
- made_of: what the price in the example is made of when it is worked out as in <method>, each with its amount.
- sum: the same as one calculation with its result, in digits.`
    : "";

  const warning = aboutInvesting
    ? " The last sentence tells them to do their own research (DYOR), that money can be lost, and that only they decide whether to invest."
    : "";

  return [
    system(languageName),
    {
      role: "user",
      content: `<idea>
${JSON.stringify(idea)}
</idea>
<person>
${alone ? "(what they told so far has nothing to do with this idea)" : JSON.stringify({ summary, known, goal, phrases })}
</person>
<project>
${JSON.stringify(about)}
</project>
<method>
${method.join("\n")}
</method>
<last_feedback>
${lastFeedback ?? "(none)"}
</last_feedback>

Write the lesson around <method>, which they have just read step by step. The method is new to them; what stands in known they can do already. Talk to them with "you", warmly and plainly, like a good teacher at their table.
${oneTask}- opening: ${opening} 2 or 3 sentences.
- why: why this method works. 1 sentence.${sum}
- example: ${example}${sum && " It says each amount in sum and what it is for."} It has the real words and numbers in it. 3 to 6 sentences.
- mistake: what beginners get wrong with this method, how to notice it and how to put it right. 2 to 4 sentences.
- today: ${price ? "what they do today" : "how they do the task today"}, and how they can see for themselves that it worked. 2 or 3 sentences.${warning}
${work}
- minutes: how long the task takes, from 15 to 120.
- done_when: ${done}
- submit_as: choose from text, voice, link, image, document.
- record: 1 to 3 things to film while doing the task (camera, screen, or hands).${investingRules}`,
    },
  ];
}
