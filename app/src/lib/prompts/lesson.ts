import type { SarvamAI } from "sarvamai";
import type { LanguageCode } from "../languages";
import { system } from "./common";
import type { Topic } from "./ideas";
import type { Profile } from "./profile";

export type SubmitAs = "text" | "voice" | "link" | "image" | "document";
export type RecordHow = "camera" | "screen" | "hands";

export type Lesson = {
  paragraphs: string[];
  steps: string[];
  task: string;
  minutes: number;
  done_when: string;
  submit_as: SubmitAs[];
  record: { how: RecordHow; what: string }[];
  // Set by our own code, not by the model: the page then shows a fixed warning.
  about_investing?: boolean;
  // Also set by our own code, so that a lesson can be written again after a change of language.
  language?: LanguageCode;
};

export const lessonSchema = {
  type: "object",
  properties: {
    paragraphs: {
      type: "array",
      // No gaps such as [number]. A length limit in here makes the model hang.
      items: { type: "string", pattern: "^[^\\[\\]]+$" },
      minItems: 5,
      maxItems: 5,
    },
    steps: {
      type: "array",
      items: { type: "string" },
      minItems: 3,
      maxItems: 5,
    },
    task: { type: "string" },
    minutes: { type: "integer", minimum: 15, maximum: 120 },
    done_when: { type: "string" },
    submit_as: {
      type: "array",
      items: {
        type: "string",
        enum: ["text", "voice", "link", "image", "document"],
      },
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
          what: { type: "string" },
        },
        required: ["how", "what"],
        additionalProperties: false,
      },
    },
  },
  required: [
    "paragraphs",
    "steps",
    "task",
    "minutes",
    "done_when",
    "submit_as",
    "record",
  ],
  additionalProperties: false,
};

export function lessonMessages(
  languageName: string,
  topic: Topic,
  profile: Profile,
  lastFeedback: string | null,
  aboutInvesting: boolean,
): SarvamAI.ChatCompletionRequestMessage[] {
  // The lesson only sees the project of its idea, so it cannot borrow from another one.
  const { summary, known, goal, phrases } = profile;
  const { about, ...rest } = topic;
  // A topic from another part of life. The rest of the profile would only pull the lesson away from it.
  const alone = about.experience === "";
  const idea = alone ? { learn: rest.learn, title: rest.title } : rest;
  // Rules that do not belong to the topic end up in the lesson, so each one is only there when it is needed.
  const priceRules = /\b(pric|cost|charg|rates?\b|fees?\b)/i.test(topic.search_phrase)
    ? " The prices they have set stay as they are, and prices of different offers are never added up. No cost of a whole month or year may be counted in full for one piece."
    : "";
  const investingRules = aboutInvesting
    ? `
This lesson is about investing, and people can lose their money. Teach how to look at an investment and check it, never which one to choose. Coins, funds, shares and projects may be named as something to take a look at, never as a good one, a pick or a tip. Never tell anybody to put money in, to buy or to start a payment, and name no amount to invest. The task, the steps and done_when are only about checking and writing down what was found. Whatever they show to others says what they checked, not what to buy. Paragraph 5 ends with this, in the language of the lesson: do your own research (DYOR), money can be lost, and invest only if you decide so yourself.`
    : "";
  const opening = alone
    ? "what they will be able to do, what they need for it, and how to tell that this is the right method."
    : "one real moment from <project> that belongs to this idea, retold to them with \"you\" and without adding anything, and what this method could change about it. Never claim that it went wrong because of something they did not say.";
  const example = alone
    ? "the method done once from start to finish on an everyday example, in the order of the steps, with everyday amounts, so they can copy it."
    : `the method done once from start to finish on their own work from this idea, with the real words written out, so they can copy it. They will show this to real people, so take amounts, prices, dates, results and names from <project>, and never make up a result or a name. When the method needs an amount that is not there, write "for example" before it and say that they put their own.${priceRules} The example is made for ${about.for_whom}.`;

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
<last_feedback>
${lastFeedback ?? "(none)"}
</last_feedback>

Write the lesson for the chosen idea. It must teach the method in learn, which is new to them. Never explain what is already in known, and never say that they cannot do something unless they said so themselves. Do not list their tools or count them. They know their own life, so do not retell it. Call them "you", never "I" or "we".
- paragraphs: exactly 5 paragraphs of 45 to 55 words each. Do not stop before the fifth.
  1: ${opening}
  2: the method, in plain words: its parts, their order, and why it works.
  3: ${example}
  4: the mistake beginners make with this method, how to notice it, and how to put it right.
  5: what to do today, and what they can check themselves to see that it worked. Never a reply, a sale or anything else that another person has to do.
  All five are finished sentences without gaps. Never mention these instructions, links, filming, handing in or the minutes that the task takes inside the paragraphs.${investingRules}
- steps: 3 to 5 clear steps for the task. Do not put numbers in front.
- task: one task on their own real work that uses this idea and leaves something they can show.
- minutes: an integer from 15 to 120.
- done_when: one check that they can do alone today, about the thing they made. It never needs a reply or anything else from another person.
- submit_as: choose from text, voice, link, image, document.
- record: 1 to 3 items telling what to film while doing the task (camera, screen, or hands), so nothing has to be filmed again.`,
    },
  ];
}
