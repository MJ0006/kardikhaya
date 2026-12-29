import type { SarvamAI } from "sarvamai";
import type { Shot } from "../fit";
import { system } from "./common";
import type { Topic } from "./ideas";
import type { Lesson } from "./lesson";

// What the texts are made from.
export type Source = {
  languageName: string;
  topic: Topic;
  lesson: Lesson;
  // Everything they sent, as one text.
  work: string;
  // The task of the lesson, or their own one.
  task: string;
  // Is the whole task done? Otherwise only a part of it.
  done: boolean;
  // Who they are, from their brand map.
  oneLine: string;
  firstName: string;
  recorded: string | null;
};

export type Posts = {
  x_post: string;
  x_thread: string[];
  threads: string;
  instagram_caption: string;
  image_text: string;
};

// Without "show" the person talks to the camera.
export type Video = { shots: Shot[] };

const POST_FIELDS = [
  "what_i_did",
  "x_post",
  "thread_1",
  "thread_2",
  "thread_3",
  "threads",
  "instagram_caption",
  "image_text",
] as const;

export type RawPosts = Record<(typeof POST_FIELDS)[number], string>;

// The thread as a list broke 4 of 6 answers in English, and the pattern for English letters broke all of them.
export const postsSchema = {
  type: "object",
  properties: Object.fromEntries(POST_FIELDS.map((name) => [name, { type: "string" }])),
  required: [...POST_FIELDS],
  additionalProperties: false,
};

// The lesson gives only its method. Its example has numbers that the model made up.
export function material({ topic, lesson, work, task, done, oneLine, firstName }: Source): string {
  return `<who_i_am>
${firstName ? `My name: ${firstName}\n` : ""}${oneLine}
My work: ${topic.about.name}, for ${topic.about.for_whom}
</who_i_am>

<learned>
${topic.title}
${lesson.paragraphs[1]}
</learned>
${
  // With the task of work that was only begun, the posts said that all of it was done.
  done ? `\n<task>\n${task}\n</task>\n` : ""
}
<work>
${work}
</work>

I learned what stands in <learned>, and then I did what stands in <work>, as I told it to my teacher. ${done ? "A short number or word in <work> is my answer to <task>. " : ""}The photos, pages and documents in <work> are mine, and I tell what is in them as my own work. Now I tell other people about it, with "I" and in simple words, as somebody who is still learning. What I did, felt, got or heard and every number about me come from <work>, and numbers and units stay as they are there. What stands only in <learned> is a tip for the reader, and I say it to them with "you".`;
}

const NAME_FIELDS = ["name_1", "name_2", "name_3", "name_4"] as const;

export const NAMES_AT_ONCE = NAME_FIELDS.length;

export type RawNames = Record<(typeof NAME_FIELDS)[number], string>;

export const namesSchema = {
  type: "object",
  properties: Object.fromEntries(NAME_FIELDS.map((name) => [name, { type: "string" }])),
  required: [...NAME_FIELDS],
  additionalProperties: false,
};

export function namesMessages(work: string): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    { role: "system", content: "You find the names of people in a text." },
    {
      role: "user",
      content: `<text>
${work}
</text>

Which people does <text> name? Write each name exactly as it stands there, with its letters and with words such as "Mr." or "ji": name_1 to name_4. Names of shops, places, apps and things are left out. A field without a name gets "-".`,
    },
  ];
}

export function postsMessages(source: Source): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(source.languageName),
    {
      role: "user",
      content: `${material(source)}

Write my posts in ${source.languageName}:
- what_i_did: all that <work> tells, as I would tell it to a friend, and as short as <work> is.
- x_post: the most interesting thing out of what_i_did, and what I did for it. 1 or 2 sentences.
- thread_1: what I wanted to learn and what it is good for, for readers who know nothing about it yet. 1 or 2 sentences.
- thread_2: what_i_did, told as a story. 1 to 3 sentences.
- thread_3: the first step for a reader who wants to try it too. 1 or 2 sentences.
- threads: what I did, and at the end a question to the readers: how they do the same thing. 2 to 4 sentences.
- instagram_caption: first what came out of it, then how I did it, then one tip for the reader. 3 to 5 sentences.
- image_text: the one thing out of what_i_did that makes people stop and look. 1 short sentence.`,
    },
  ];
}

// The form saves what they ticked and their note, such as "hands, screen: writing the price".
const TICKED = /^(?:(?:camera|screen|hands)(?:, |: |$))+/;
const PLAIN = { screen: "my screen", hands: "my hands" };

// The pieces that they really recorded, in their own words. Whoever only filmed themselves talks to the camera anyway.
export function recordedParts(recorded: string | null): string[] {
  const all = recorded ?? "";
  const note = all.replace(TICKED, "");
  const ticked = Object.entries(PLAIN).flatMap(([kind, text]) =>
    (all.match(TICKED)?.[0] ?? "").includes(kind) ? [text] : [],
  );
  const parts = note.split(/[.,;\n।]+/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 ? [...new Set(parts)].slice(0, 12) : ticked;
}

const SAY_FIELDS = ["say_1", "say_2", "say_3"] as const;

export type RawVideo = Record<(typeof SAY_FIELDS)[number], string>;

// Only plain texts. With a list of the recorded parts next to them, English words came out misspelled ("pinnde", "wa nt").
export const videoSchema = {
  type: "object",
  properties: Object.fromEntries(SAY_FIELDS.map((name) => [name, { type: "string" }])),
  required: [...SAY_FIELDS],
  additionalProperties: false,
};

export function videoMessages(source: Source): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(source.languageName),
    {
      role: "user",
      content: `${material(source)}

Write what I say in a short video, in ${source.languageName} and in whole sentences:
- say_1: what I wanted to learn and what it is good for, for viewers who know nothing about it yet. 1 or 2 sentences.
- say_2: what I did and what came out of it, in the order in which it happened, as <work> tells it. 1 to 5 short sentences.
- say_3: the first step for a viewer who wants to try it too. 1 or 2 sentences.`,
    },
  ];
}
