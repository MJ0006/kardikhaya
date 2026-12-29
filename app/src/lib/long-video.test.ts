import { expect, test } from "vitest";
import { chaptersOf, descriptionOf, madeOf } from "./long-video";
import { chapterPlan, type LongVideo } from "./prompts/long-video";

const shot = (seconds: number, say: string) => ({ seconds, show: null, say });
const video: LongVideo = {
  made: 4,
  clean: { work: "", task: "", title: "", teacher: "" },
  chapters: [
    { title: "Why a price", shots: [shot(40, "One."), shot(25, "Two.")] },
    { title: "", shots: [] },
    { title: "What I did", shots: [shot(70, "Three.")] },
    null,
  ],
  frame: { titles: ["A"], description: "How I found a price.", thumbnail: "My price" },
};
const page = (url: string) => ({ url, title: url, text: "", kind: "page" }) as never;

test("The plan follows the lesson, also an old one without steps", () => {
  const part = { title: "Count", teach: "Count your hours." } as never;
  expect(chapterPlan({ parts: [part, part], paragraphs: [] }).map(({ kind }) => kind)).toEqual(["start", "step", "step", "story", "better", "end"]);
  expect(chapterPlan({ paragraphs: ["", "The method."] })[1]).toEqual({ kind: "step", title: "", teach: "The method." });
});

test("Empty and missing chapters are not shown, and the times add up", () => {
  expect(madeOf(video)).toBe(4);
  expect(chaptersOf(video).map(({ at, title, index }) => [at, title, index])).toEqual([["0:00", "Why a price", 0], ["1:05", "What I did", 2]]);
});

test("The description names the chapters and only the pages that the lesson used", () => {
  const parts = [{ source: 1 }, { source: 1 }, {}] as never;
  expect(descriptionOf(video, { parts }, [page("https://a.example"), page("https://b.example")])).toBe(
    "How I found a price.\n\n0:00 Why a price\n1:05 What I did\n\nhttps://b.example",
  );
  expect(descriptionOf({ ...video, frame: undefined, chapters: [] }, {}, [])).toBe("");
});
