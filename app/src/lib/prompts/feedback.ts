import type { SarvamAI } from "sarvamai";
import type { Applied } from "../days";
import { system } from "./common";
import type { Topic } from "./ideas";
import type { Lesson } from "./lesson";
import { sentencesOf } from "./profile";

export type Feedback = {
  // When this work was sent. A page may only replace the work that it knows, and feedback only counts for the work it was written for.
  sent: string;
  // "waiting" means that the work is saved and has no feedback yet.
  applied: Applied | "waiting";
  // The link could not be opened.
  unread?: boolean;
  // A file could not be read.
  unread_file?: boolean;
  worked?: string;
  fix?: string;
  next_focus?: string;
};

export type Judged = {
  // "off topic" means that their own task has nothing to do with the lesson.
  applied: Applied | "off topic";
  // They ask something, or something stops them.
  stuck: boolean;
};

// What the model fills in. Work that is sent back gets other fields, because it has nothing yet that is good.
export type RawFeedback =
  | { seen?: string; shown?: string; good: string; weak: string; better: string; next_focus: string }
  | { shown?: string; reply?: string; first_step: string; send: string };

const text = { type: "string" };
const MOST_SENTENCES = 30;
// Whoever writes without full stops would get the whole text back as the quote.
const partsOf = (sentence: string) => sentence.match(/.{1,200}(?=\s|$)|\S+/g) ?? [];

// Stands above what the image model saw. These are not the person's words, so they are never quoted.
export const PHOTO_HEAD = "What a photo shows:";
const hasPhoto = (work: string) => work.includes(PHOTO_HEAD);
const HEADS = /^(Web page|Document) .*:$/gm;

const isSentBack = ({ applied }: Judged) => applied === "no" || applied === "off topic";

export function feedbackSchema(judged: Judged, work: string) {
  const properties = isSentBack(judged)
    ? {
        // Otherwise nobody knows why their photo was not enough.
        ...(hasPhoto(work) && { shown: text }),
        // Asked for in every case, it told people about work that they had never done.
        ...((judged.stuck || judged.applied === "off topic") && { reply: text }),
        first_step: text,
        send: text,
      }
    : {
        ...(hasPhoto(work)
          ? { shown: text }
          : {
              // One of their own sentences, because a copied one lost its commas or came back translated.
              seen: {
                type: "string",
                enum: [
                  ...new Set(
                    sentencesOf(work.replace(HEADS, "").trim())
                      .flatMap(partsOf)
                      .map((part) => part.trim())
                      .slice(0, MOST_SENTENCES),
                  ),
                ],
              },
            }),
        good: text,
        weak: text,
        better: text,
        next_focus: text,
      };
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

// The model forgets capital letters and the last full stop.
export function tidy(sentences: string): string {
  const said = sentences
    .trim()
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, before, letter) => before + letter.toUpperCase());
  return /[.!?।॥…”"')]$/.test(said) ? said : `${said}.`;
}

export function toFeedback(raw: RawFeedback): Pick<Feedback, "worked" | "fix" | "next_focus"> {
  if ("first_step" in raw) {
    return { fix: [raw.shown, raw.reply, raw.first_step, raw.send].filter((t) => t !== undefined).map(tidy).join(" ") };
  }
  return {
    worked: `${raw.shown === undefined ? `“${raw.seen}”` : tidy(raw.shown)} ${tidy(raw.good)}`,
    fix: `${tidy(raw.weak)} ${tidy(raw.better)}`,
    next_focus: tidy(raw.next_focus),
  };
}

// What the next lesson goes on from.
export function nextStep(feedback: Feedback | null | undefined): string | null {
  return feedback?.next_focus ? `${feedback.fix} ${feedback.next_focus}` : null;
}

export function feedbackMessages(
  languageName: string,
  topic: Topic,
  lesson: Lesson,
  ownTask: string | null,
  work: string,
  judged: Judged,
): SarvamAI.ChatCompletionRequestMessage[] {
  const investing = lesson.about_investing
    ? "\nThis lesson is about checking investments. Speak only about how well they checked and wrote it down."
    : "";
  // Whoever is off topic gets the way back to the task of the lesson.
  const offTopic = judged.applied === "off topic";
  const task = offTopic ? lesson.task : (ownTask ?? lesson.task);
  const reply = offTopic
    ? `
- reply: that their own task, "${ownTask}", belongs to another subject than this lesson. 1 sentence.`
    : judged.stuck
      ? `
- reply: the solution for what stops them or for what they ask in <work>. 1 or 2 sentences.`
      : "";
  const fields = isSentBack(judged)
    ? `${
        hasPhoto(work)
          ? `
- shown: what their photo in <work> shows, and what of <task> cannot be seen in it. 1 short sentence.`
          : ""
      }${reply}
- first_step: the first small step of <task>, for the next 10 minutes, with what they already have. 1 sentence.
- send: what they write or show here afterwards, so that you can see what came out. 1 sentence.`
    : `
${
  hasPhoto(work)
    ? `- shown: what proves best in <work> that they used the method, told to them with "you": its numbers, words or things, and whether it is in their photo, their document or their own text. 1 sentence of at most 20 words.`
    : "- seen: the sentence from <work> that shows best how they used the method."
}
- good: what is good about this, and what that does for ${topic.about.for_whom}. 1 or 2 sentences.
- weak: ${judged.applied === "partly" ? "what of <task> is still open in <work>" : "the part of the method that <work> uses least"}. 1 sentence.
- better: how they put that right in this same piece of work, with its own words, numbers or things. 1 or 2 sentences.
- next_focus: the skill that comes after this one, as the title of the next lesson, in 4 to 10 words. It teaches something else than <lesson> and uses what came out of <work>.`;

  return [
    system(languageName),
    {
      role: "user",
      content: `<lesson>
${JSON.stringify({ title: topic.title, learn: topic.learn, method: lesson.paragraphs[1] })}
</lesson>
<task>
${task}
</task>
<work>
${work}
</work>

This person learned the method in <lesson>, was given <task>, and sent <work>. Read <work> closely and answer them with "you", warmly and plainly, like a good teacher at their table.${fields}${investing}`,
    },
  ];
}
