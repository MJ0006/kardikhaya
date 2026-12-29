import type { Page } from "./pick";
import type { LongVideo } from "./prompts/long-video";
import type { Lesson } from "./prompts/lesson";

// YouTube shows at most 5,000 signs.
const MOST_DESCRIPTION = 5_000;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export const madeOf = ({ chapters, frame }: Pick<LongVideo, "chapters" | "frame">) =>
  chapters.filter((chapter) => chapter !== null).length + (frame ? 1 : 0);

// The chapters that can be shown, with their place in the video.
export function chaptersOf({ chapters }: Pick<LongVideo, "chapters">) {
  let at = 0;
  return chapters.flatMap((chapter, index) => {
    if (!chapter || chapter.shots.length === 0) return [];
    const seconds = chapter.shots.reduce((sum, shot) => sum + shot.seconds, 0);
    const shown = { ...chapter, index, seconds, at: clock(at) };
    at += seconds;
    return [shown];
  });
}

// What goes below the video: the text, the chapters with their times, and the pages that the lesson is made from.
export function descriptionOf(video: LongVideo, lesson: Pick<Lesson, "parts">, pages: Page[]): string {
  const used = new Set(lesson.parts?.flatMap(({ source }) => (source === undefined ? [] : [source])));
  const links = pages.filter((_, i) => used.has(i)).map(({ url }) => url);
  return [
    video.frame?.description ?? "",
    chaptersOf(video).map(({ at, title }) => `${at} ${title}`).join("\n"),
    links.join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MOST_DESCRIPTION);
}
