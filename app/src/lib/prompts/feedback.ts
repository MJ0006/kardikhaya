import type { SarvamAI } from "sarvamai";
import type { Applied } from "../days";
import { capitals } from "../languages";
import { system, textIn } from "./common";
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
  // What is new against the interview. Missing when they told nothing about this before.
  compared?: string;
  fix?: string;
  next_focus?: string;
};

export type Judged = {
  // "off topic" means that their own task has nothing to do with the lesson.
  applied: Applied | "off topic";
  // They ask something, or something stops them.
  stuck: boolean;
  // They only say that it is done.
  bare: boolean;
};

// What the model fills in. Work that is sent back gets other fields, because it has nothing yet that is good.
export type RawFeedback =
  | ({ seen?: string; shown?: string; good: string; compared?: string } & Record<(typeof BETTER)[number] | (typeof NEXT)[number], string>)
  | { shown?: string; reply?: string; first_step?: string; send: string }
  | { shown?: string; reply?: string; question_1: string; question_2: string };

// Three of each, and Prism picks one. One title alone was the lesson they had just finished in every third text.
const BETTER = ["better_1", "better_2", "better_3"] as const;
const NEXT = ["next_1", "next_2", "next_3"] as const;

const MOST_SENTENCES = 30;
// Whoever writes without full stops would get the whole text back as the quote.
const partsOf = (sentence: string) => sentence.match(/.{1,200}(?=\s|$)|\S+/g) ?? [];

// Stands above what the image model saw. These are not the person's words, so they are never quoted.
export const PHOTO_HEAD = "What a photo shows:";
const hasPhoto = (work: string) => work.includes(PHOTO_HEAD);
const HEADS = /^(Web page|Document) .*:$/gm;
// The names that our prompt gives to the parts. One text said "now <work> shows you told the story".
export const hasLabel = (text: string) => /<\/?(work|task|lesson|asked|told_before)>/.test(text);
export const hasPage = (work: string) => work.search(HEADS) !== -1;
// A web page has words of the website too. 11 of 15 texts about GitHub pages praised "You can’t perform that action at this time.", so a page is told and never quoted, like a photo.
const pagesIn = (work: string) => work.match(/^Web page .*:$/gm)?.length ?? 0;

const PARTS = new RegExp(`^(?=(?:Web page|Document) .*:$|${PHOTO_HEAD}$)`, "m");
export const withoutPages = (work: string) =>
  work
    .split(PARTS)
    .filter((part) => !part.startsWith("Web page "))
    .join("")
    .trim();

const MAX_PAGES = 5;

// There is one box for a link, and whoever has three writes the others into the text.
export function linksOf(link: string | null, text: string | null): string[] {
  const inText = text?.match(/https?:\/\/[^\s<>"'()[\]]+/g) ?? [];
  const links = [link ?? "", ...inText.map((found) => found.replace(/[.,;:!?।]+$/, ""))];
  return [...new Set(links.flatMap((one) => URL.parse(one)?.href ?? []))].slice(0, MAX_PAGES);
}

const START_OF_PAGE = 10_000;

// From the title on, because on GitHub 2,700 characters of menus and file names stand before it. Without the signs of links and bold words, because the feedback quotes from it.
export function plainPage(page: string): string {
  const title = Math.max(page.slice(0, START_OF_PAGE).search(/^# /m), 0);
  return page
    .slice(title, title + START_OF_PAGE)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replaceAll("**", "");
}

const isSentBack = ({ applied }: Judged) => applied === "no" || applied === "off topic";

// Their sentences, for the quote. An address is nothing to praise.
function quotable(work: string): string[] {
  const all = work.replace(HEADS, "").trim();
  const words = all.replace(/https?:\/\/\S+/g, "").trim();
  const parts = sentencesOf(words || all)
    .flatMap(partsOf)
    .map((part) => part.trim());
  return [...new Set(parts.slice(0, MOST_SENTENCES))];
}

export function feedbackSchema(
  languageName: string,
  judged: Judged,
  work: string,
  told: string[] = [],
) {
  const text = textIn(languageName);
  const properties = isSentBack(judged)
    ? {
        // Otherwise nobody knows why their photo was not enough.
        ...((hasPhoto(work) || hasPage(work)) && { shown: text }),
        // Asked for in every case, it told people about work that they had never done.
        ...((judged.stuck || judged.applied === "off topic") && { reply: text }),
        ...(judged.bare
          ? // Two questions in one field broke the JSON five times in a row.
            { question_1: text, question_2: text }
          : {
              // For somebody who is stuck, the reply is the first step.
              ...(!(judged.stuck && judged.applied === "no") && { first_step: text }),
              send: text,
            }),
      }
    : {
        ...(hasPhoto(work) || pagesIn(work) > 0
          ? { shown: text }
          : {
              // One of their own sentences, because a copied one lost its commas or came back translated.
              seen: {
                type: "string",
                enum: quotable(work),
              },
            }),
        good: text,
        ...(told.length > 0 && { compared: text }),
        // There was a field for what is weak. It had to be filled in for good work too, and in 8 of 25 texts it said that something was missing which was there.
        ...Object.fromEntries([...BETTER, ...NEXT].map((name) => [name, text])),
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
  const said = capitals(sentences.trim());
  return /[.!?।॥…”"')]$/.test(said) ? said : `${said}.`;
}

export type Written = { worked?: string; compared?: string; fixes: string[]; next: string[] };

export function toFeedback(raw: RawFeedback): Written {
  if (!("good" in raw)) {
    const rest =
      "question_1" in raw
        ? [raw.question_1, raw.question_2].map((question) => question.trim().replace(/[.।?]*$/, "?"))
        : [raw.first_step, raw.send];
    const parts = [raw.shown, raw.reply, ...rest];
    return { fixes: [parts.filter((t) => t !== undefined).map(tidy).join(" ")], next: [] };
  }
  return {
    worked: `${raw.shown === undefined ? `“${raw.seen}”` : tidy(raw.shown)} ${tidy(raw.good)}`,
    ...(raw.compared && { compared: tidy(raw.compared) }),
    fixes: BETTER.map((name) => tidy(raw[name])),
    next: NEXT.map((name) => tidy(raw[name])),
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
  asked: string | null = null,
  told: string[] = [],
): SarvamAI.ChatCompletionRequestMessage[] {
  const investing = lesson.about_investing
    ? "\nThis lesson is about checking investments. Speak only about how well they checked and wrote it down."
    : "";
  // Whoever is off topic gets the way back to the task of the lesson.
  const offTopic = judged.applied === "off topic";
  // Next to a link, 6 of 10 texts said that the person had attached "1 real workflow test", which stood only in the method. Without the method, work without a link got the same lesson again as the next one, 5 times in 28.
  const method = pagesIn(work) > 0 && !isSentBack(judged) ? {} : { method: lesson.paragraphs[1] };
  const task = offTopic ? lesson.task : (ownTask ?? lesson.task);
  const reply = offTopic
    ? `
- reply: that their own task, "${ownTask}", belongs to another subject than this lesson. 1 sentence.`
    : judged.stuck
      ? `
- reply: tell them the solution for what stops them or for what they ask in <work>, and what they do first now. 2 sentences.`
      : "";
  const fields = isSentBack(judged)
    ? `${
        hasPhoto(work) || hasPage(work)
          ? `
- shown: what their ${hasPhoto(work) ? "photo" : "page or document"} in <work> shows, and what of <task> cannot be seen in it. 1 short sentence.`
          : ""
      }${reply}${
        judged.bare
          ? `
- question_1, question_2: they say that <task> is done, but not what came out. Ask them for it. Each one is 1 short question whose answer is a number, a name or a sentence that only somebody who did <task> knows. The answer does not stand in <task>, and is never just yes or no.`
          : `${
              judged.stuck && !offTopic
                ? ""
                : `
- first_step: tell them the first small step of <task>, for the next 10 minutes, with what they already have. 1 sentence.`
            }
- send: tell them what to write or show here afterwards, so that you can see what came out. 1 sentence.`
      }`
    : `
${
  hasPhoto(work)
    ? `- shown: what proves best in <work> that they used the method, told to them with "you": its numbers, words or things, and whether it is in their photo, their document or their own text. 1 sentence of at most 20 words.`
    : pagesIn(work) > 0
      ? // Asked for what proves the method, it praised an email and a spreadsheet from <task> that nobody had sent, in 7 of 10 texts.
        `- shown: what this person made, as <work> shows it, told to them with "you": ${pagesIn(work) > 1 ? "the name of each thing, and one thing that one of them does or says. 1 or 2 sentences." : "its name, and one thing that it does or says. 1 sentence."}`
      : "- seen: the sentence from <work> that shows best how they used the method."
}
- good: what is good about ${pagesIn(work) > 0 && !hasPhoto(work) ? "what you named in shown" : "this"}, and what that does for ${topic.about.for_whom}. 1 or 2 sentences.${
        told.length > 0
          ? `
- compared: how far they are now, next to how far they were before this lesson: first the one thing from <told_before> that they could not do, had not done or did in another way, without its numbers, then what <work> shows now. Kind, never a reproach. 1 sentence.`
          : ""
      }
- better_1, better_2, better_3: three different ${
        judged.applied === "partly"
          ? `ways to go on with this same piece of work until this is reached: "${lesson.done_when}"`
          : `small things that are not in <work> yet, to add to this same piece of work, and that ${topic.about.for_whom} would notice`
      }. Each one is 1 sentence that tells them what to do, with the words, numbers or things from <work>. Never calculate anything yourself.
- next_1, next_2, next_3: three different skills to learn after the one in <lesson>, each in 4 to 10 words. Each one starts from what came out of <work> and leads to something they cannot do yet.`;

  return [
    system(languageName),
    {
      role: "user",
      content: `<lesson>
${JSON.stringify({ title: topic.title, learn: topic.learn, ...method })}
</lesson>
<task>
${task}
</task>${asked === null ? "" : `\n<asked>\n${asked}\n</asked>`}
<work>
${work}
</work>${told.length > 0 ? `\n<told_before>\n${told.join("\n")}\n</told_before>` : ""}

This person learned the method in <lesson>, was given <task>, and sent <work>.${asked === null ? "" : " <work> is their answer to <asked>, which you wrote to them before."}${told.length > 0 ? " <told_before> is what they told you about it in the first interview." : ""} Read <work> closely and answer them with "you", warmly and plainly, like a good teacher at their table. Answer in ${languageName}, also when <work> is in another language.${fields}${investing}`,
    },
  ];
}
