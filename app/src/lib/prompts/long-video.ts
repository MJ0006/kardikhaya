import type { SarvamAI } from "sarvamai";
import type { Shot } from "../fit";
import { system } from "./common";
import { material, type Source } from "./content";
import type { Lesson } from "./lesson";

export type Chapter = { title: string; shots: Shot[] };

export type LongVideo = {
  // How many pieces are ready. Two devices that write at once are told apart by it.
  made: number;
  // Their texts without names and addresses, so that this is done once and not for each chapter.
  clean: { work: string; task: string; title: string; teacher: string };
  // In the order of the video. null: not written yet. Without shots: nothing true could be said.
  chapters: (Chapter | null)[];
  // Written last, when the script is there.
  frame?: { titles: string[]; description: string; thumbnail: string };
};

export type Piece =
  | { kind: "start" | "story" | "better" | "end" }
  | { kind: "step"; title: string; teach: string };

// The chapters come from our own code. They follow the lesson and the work, so that nothing has to be made up to fill the time.
export function chapterPlan({ parts, paragraphs }: Pick<Lesson, "parts" | "paragraphs">): Piece[] {
  const steps = parts?.length ? parts : [{ title: "", teach: paragraphs[1] ?? "" }];
  return [
    { kind: "start" },
    ...steps.map(({ title, teach }): Piece => ({ kind: "step", title, teach })),
    { kind: "story" },
    { kind: "better" },
    { kind: "end" },
  ];
}

export const SAY = ["say_1", "say_2", "say_3"] as const;

export type RawChapter = Record<"title" | (typeof SAY)[number], string>;

const texts = (names: readonly string[]) => ({
  type: "object",
  properties: Object.fromEntries(names.map((name) => [name, { type: "string" }])),
  required: [...names],
  additionalProperties: false,
});

export const chapterSchema = texts(["title", ...SAY]);

// Who speaks to whom stands inside each field. As a sentence of its own, the model said it in the video.
const ASKED: Record<Piece["kind"], string> = {
  start: `- title: what I learned, 2 to 6 words.
- say_1: the everyday problem of people who cannot do this yet. 2 or 3 sentences.
- say_2: who I am, and what I wanted to learn, told by me with "I". 2 or 3 sentences.
- say_3: what <learned> makes possible, told to the person with "you". 1 or 2 sentences.`,
  step: `- title: the name of <step>, 2 to 6 words.
- say_1: what this is good for, told to the person with "you". 2 or 3 sentences.
- say_2: the moves of <step>, one after the other, told to the person with "you". 3 to 5 short sentences.
- say_3: what they see when it worked, told to the person with "you". 1 or 2 sentences.`,
  story: `- title: what came out in <work>, 2 to 6 words.
- say_1: how I began, as <work> tells it. 1 to 3 sentences.
- say_2: what I did, in the order in which it happened, as <work> tells it. 2 to 6 short sentences.
- say_3: what came out of it, as <work> tells it. 1 to 3 sentences.`,
  better: `- title: the change from <my_teacher_said_to_me>, 2 to 6 words.
- say_1: what I did well, from <my_teacher_said_to_me>, told by me with "I". 1 or 2 sentences.
- say_2: what I will change the next time, from <my_teacher_said_to_me>, told by me with "I will". 1 to 3 sentences.
- say_3: a tip for their own work, told to the person with "you". 1 or 2 sentences.`,
  end: `- title: the first small move of <learned>, 2 to 6 words.
- say_1: the moves of <learned> once more, told to the person with "you". 2 to 4 short sentences.
- say_2: the first small move for today, told to the person with "you". 1 or 2 sentences.
- say_3: a question about their own work, told to the person with "you". 1 sentence.`,
};

export function chapterMessages(
  source: Source,
  piece: Piece,
  teacher: string,
): SarvamAI.ChatCompletionRequestMessage[] {
  const more =
    piece.kind === "step"
      ? `\n\n<step>\n${piece.title}\n${piece.teach}\n</step>`
      : piece.kind === "better"
        ? `\n\n<my_teacher_said_to_me>\n${teacher}\n</my_teacher_said_to_me>`
        : "";
  // With their work in sight, a step told the whole story, before the chapter about it.
  const seen = piece.kind === "step" ? material(source).split("\n<work>\n")[0] : material(source);
  return [
    system(source.languageName),
    {
      role: "user",
      content: `${seen}${more}

I make a long video about it. This is one chapter of it. Write what I say in this chapter, in ${source.languageName} and in whole sentences:
${ASKED[piece.kind]}`,
    },
  ];
}

export type RawFrame = Record<"title_1" | "title_2" | "title_3" | "description" | "thumbnail", string>;

export const frameSchema = texts(["title_1", "title_2", "title_3", "description", "thumbnail"]);

export function frameMessages(source: Source, script: string): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(source.languageName),
    {
      role: "user",
      content: `${material(source)}

<script>
${script}
</script>

<script> is what I say in my long video. Write what stands around it on YouTube, in ${source.languageName}:
- title_1: the name of the video, made from <learned>. At most 9 words.
- title_2: a question about <learned>, as people type it into a search. At most 9 words.
- title_3: the name of the video, made from what I did in <work>, with "I". At most 9 words.
- description: what the video shows and for whom it is. 2 or 3 sentences.
- thumbnail: the 2 to 5 words on the picture.`,
    },
  ];
}
