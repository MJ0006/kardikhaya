import { hasGaps } from "./check-work";
import { cutTo, trimShots } from "./fit";
import { madeOf } from "./long-video";
import { inLanguage, onlyTrue, shotsOf, TooLittle, TRIES, Unfinished, withoutNames } from "./make-content";
import type { Source } from "./prompts/content";
import type { Feedback } from "./prompts/feedback";
import {
  chapterMessages,
  chapterPlan,
  chapterSchema,
  frameMessages,
  frameSchema,
  SAY,
  type Chapter,
  type LongVideo,
  type Piece,
  type RawChapter,
  type RawFrame,
} from "./prompts/long-video";
import { askJson } from "./sarvam";

const MOST_TITLE = 100;
const MOST_THUMBNAIL = 40;
const TEACHER = "\n\nMy teacher told me: ";

export const piecesOf = (source: Source) => chapterPlan(source.lesson).length + 1;

async function writeChapter(
  userId: string | null,
  source: Source,
  piece: Piece,
  teacher: string,
): Promise<Chapter | null> {
  // What the teacher said about the work is true too.
  const known = piece.kind === "better" ? { ...source, work: `${source.work}${TEACHER}${teacher}` } : source;
  for (let i = 0; i < TRIES; i++) {
    const { title, ...raw } = await inLanguage(source.languageName, () =>
      askJson<RawChapter>(userId, "chapter", chapterSchema, chapterMessages(source, piece, teacher)),
    );
    const checked = await onlyTrue(userId, known, raw);
    const kept = SAY.flatMap((name) => checked[name].kept);
    const isTold = kept.some(({ happened }) => happened);
    if (kept.length === 0 || (piece.kind === "story" && !isTold)) continue;
    // Only the story shows what they recorded. In the other chapters they talk to the viewers, one thought at a time.
    const groups = piece.kind === "story" ? [kept] : SAY.map((name) => checked[name].kept);
    const recorded = piece.kind === "story" ? source.recorded : null;
    const shots = (
      await Promise.all(groups.map((group) => shotsOf(userId, recorded, group.map(({ text }) => text))))
    ).flat();
    // A step already has a name in the lesson. The model called most chapters after the whole video.
    const name = (piece.kind === "step" && piece.title.trim()) || title.trim() || source.topic.title;
    return { title: cutTo(MOST_TITLE, name), shots: trimShots(shots) };
  }
  return null;
}

// Writes the next piece: first the story, because without one there is no video, then the other chapters, and at the end the titles.
export async function nextPiece(
  userId: string | null,
  given: Source,
  feedback: Pick<Feedback, "worked" | "fix">,
  before: LongVideo | null,
): Promise<LongVideo> {
  const plan = chapterPlan(given.lesson);
  let video = before;
  if (!video) {
    const said = [feedback.worked, feedback.fix].filter(Boolean).join(" ");
    const [ready, gaps] = await Promise.all([
      withoutNames(userId, { ...given, work: `${given.work}${TEACHER}${said}` }),
      hasGaps(userId, given.work),
    ]);
    if (gaps) throw new Unfinished();
    const cut = ready.work.lastIndexOf(TEACHER);
    video = {
      made: 0,
      clean: {
        work: ready.work.slice(0, cut),
        task: ready.task,
        title: ready.topic.title,
        teacher: ready.work.slice(cut + TEACHER.length),
      },
      chapters: plan.map(() => null),
    };
  }
  const { clean } = video;
  const source = { ...given, work: clean.work, task: clean.task, topic: { ...given.topic, title: clean.title } };
  const story = plan.findIndex(({ kind }) => kind === "story");
  const next = video.chapters[story] ? video.chapters.indexOf(null) : story;

  if (next >= 0) {
    const chapter = await writeChapter(userId, source, plan[next], clean.teacher);
    if (!chapter && next === story) throw new TooLittle();
    const chapters = video.chapters.with(next, chapter ?? { title: "", shots: [] });
    return { ...video, chapters, made: madeOf({ chapters }) };
  }

  const script = video.chapters
    .flatMap((chapter) => (chapter ? [`${chapter.title}\n${chapter.shots.map(({ say }) => say).join(" ")}`] : []))
    .join("\n\n");
  const raw = await inLanguage(source.languageName, () =>
    askJson<RawFrame>(userId, "frame", frameSchema, frameMessages(source, script)),
  );
  const checked = await onlyTrue(userId, { ...source, work: `${source.work}${TEACHER}${clean.teacher}` }, raw);
  const text = (name: keyof RawFrame) => checked[name].kept.map((one) => one.text).join(" ");
  const titles = [...new Set([text("title_1"), text("title_2"), text("title_3")])].filter(Boolean);
  const frame = {
    titles: (titles.length > 0 ? titles : [source.topic.title]).map((title) => cutTo(MOST_TITLE, title)),
    description: text("description"),
    thumbnail: cutTo(MOST_THUMBNAIL, text("thumbnail") || source.topic.title),
  };
  return { ...video, frame, made: madeOf({ chapters: video.chapters, frame }) };
}
