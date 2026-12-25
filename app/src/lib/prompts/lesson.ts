import type { SarvamAI } from "sarvamai";
import type { Answer } from "../interview";
import { formatAnswers, system } from "./common";
import type { Idea } from "./ideas";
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
  links: number[];
};

export const lessonSchema = {
  type: "object",
  properties: {
    paragraphs: {
      type: "array",
      items: { type: "string" },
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
    links: {
      type: "array",
      items: { type: "integer" },
      minItems: 0,
      maxItems: 3,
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
    "links",
  ],
  additionalProperties: false,
};

export function lessonMessages(
  languageName: string,
  idea: Idea,
  profile: Profile,
  answers: Answer[],
  lastFeedback: string | null,
  webResults: { title: string; url: string }[],
): SarvamAI.ChatCompletionRequestMessage[] {
  const webBlock =
    webResults.length > 0
      ? webResults.map((r, i) => `${i + 1}. ${r.title} - ${r.url}`).join("\n")
      : "(none)";

  return [
    system(languageName),
    {
      role: "user",
      content: `<idea>
${JSON.stringify(idea)}
</idea>
<profile>
${JSON.stringify(profile)}
</profile>
<answers>
${formatAnswers(answers)}
</answers>
<last_feedback>
${lastFeedback ?? "(none)"}
</last_feedback>
<web_results>
${webBlock}
</web_results>

Write the lesson for the chosen idea. It must teach the method in learn, which is new to them. Never explain what is already in known, and never say that they cannot do something unless they said so themselves. Do not list their tools or count them. They know their own life, so do not retell it: use one real moment from <answers> that belongs to this idea, and teach with it. Call them "you", never "I" or "we".
- paragraphs: exactly 5 paragraphs of 45 to 55 words each. Do not stop before the fifth.
  1: one real moment from <answers> that belongs to this idea, where not knowing this method cost them something.
  2: the method, in plain words: its parts, their order, and why it works.
  3: the method done once from start to finish on their own work from this idea, with the real words written out, so they can copy it. A result, a count or a date may only come from <answers>. If it is not there, write a gap to fill in, such as [your number], because they may publish this. Only when the method works out a price or a cost: choose numbers, say "for example", write out each part and the total, and check that it adds up. In every other lesson, add nothing up.
  4: the mistake beginners make with this method, how to notice it, and how to put it right.
  5: what to do today, and how to tell if it worked.
  Never mention links, filming or handing in inside the paragraphs.
- steps: 3 to 5 clear steps for the task. Do not put numbers in front.
- task: one task on their own real work that uses this idea and leaves something they can show.
- minutes: an integer from 15 to 120.
- done_when: one check that anyone could see today, without waiting for other people.
- submit_as: choose from text, voice, link, image, document.
- record: 1 to 3 items telling what to film while doing the task (camera, screen, or hands), so nothing has to be filmed again.
- links: 0 to 3 numbers from <web_results> (counted from 1), only pages that teach this topic.`,
    },
  ];
}
