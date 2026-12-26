import type { SarvamAI } from "sarvamai";
import { system } from "./common";
import type { Idea } from "./ideas";
import { projectLabel, type Profile } from "./profile";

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
  idea: Idea,
  profile: Profile,
  lastFeedback: string | null,
): SarvamAI.ChatCompletionRequestMessage[] {
  // The lesson only sees the project of its idea, so it cannot borrow from another one.
  const { projects, summary, known, goal, phrases } = profile;
  const own = projects.filter((p) => idea.project === projectLabel(p));

  return [
    system(languageName),
    {
      role: "user",
      content: `<idea>
${JSON.stringify(idea)}
</idea>
<person>
${JSON.stringify({ summary, known, goal, phrases })}
</person>
<project>
${JSON.stringify(own)}
</project>
<last_feedback>
${lastFeedback ?? "(none)"}
</last_feedback>

Write the lesson for the chosen idea. It must teach the method in learn, which is new to them. Never explain what is already in known, and never say that they cannot do something unless they said so themselves. Do not list their tools or count them. They know their own life, so do not retell it: use one real moment from <project> that belongs to this idea, and teach with it. Call them "you", never "I" or "we".
- paragraphs: exactly 5 paragraphs of 45 to 55 words each. Do not stop before the fifth.
  1: one real moment from <project> that belongs to this idea, retold to them with "you" and without adding anything, and what this method could change about it. Never claim that it went wrong because of something they did not say.
  2: the method, in plain words: its parts, their order, and why it works.
  3: the method done once from start to finish on their own work from this idea, with the real words written out, so they can copy it. Every number, price, date and finding must come from <project>, and the prices they have set stay as they are. For anything else write a gap to fill in, such as [number] or [what you found], because they will show this to real people. Never add up the prices of different offers.
  4: the mistake beginners make with this method, how to notice it, and how to put it right.
  5: what to do today, and what they can check themselves to see that it worked. Never a reply, a sale or anything else that another person has to do.
  The whole lesson speaks to the people in for_whom. Only paragraph 3 may have gaps in square brackets. The other four are finished sentences, and none of them says how many minutes the task takes.
  Never mention links, filming or handing in inside the paragraphs.
- steps: 3 to 5 clear steps for the task. Do not put numbers in front.
- task: one task on their own real work that uses this idea and leaves something they can show.
- minutes: an integer from 15 to 120.
- done_when: one check that they can do alone today, about the thing they made. It never needs a reply or anything else from another person.
- submit_as: choose from text, voice, link, image, document.
- record: 1 to 3 items telling what to film while doing the task (camera, screen, or hands), so nothing has to be filmed again.`,
    },
  ];
}
