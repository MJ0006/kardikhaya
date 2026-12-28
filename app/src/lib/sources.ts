import type { Page } from "./pick";
import type { Topic } from "./prompts/ideas";
import {
  searchMessages,
  searchSchema,
  stepsMessages,
  stepsSchema,
  type RawStep,
  type SearchWords,
} from "./prompts/teach";
import { askJson, decideAll } from "./sarvam";
import { readPage, readVideo, search, type Line } from "./treg";

// A page or a video that was really read.
export type Source = Page & { text: string; lines?: Line[] };

// One step of the method, the place in a source that explains it, and in a video the second.
export type Step = { step: string; source: number; around: string; at?: number };

// Pages came in 1 to 2 seconds and the words of a video in 1 to 2. A slow one is left out.
const READ_MS = 8_000;
const MOST_LETTERS = 12_000;
const LEAST_LETTERS = 800;

export const videoOf = (url: string): string | undefined =>
  url.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/)?.[1];

// Links and pictures of a page are only in the way.
export const plain = (page: string) =>
  page
    .slice(0, 60_000)
    .replace(/!?\[([^[\]]*)\]\([^()]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

async function read(userId: string | null, page: Page): Promise<Source | null> {
  if (page.video) {
    const lines = await readVideo(userId, page.video, READ_MS);
    return lines && { ...page, lines, text: lines.map((line) => line.text).join(" ").slice(0, MOST_LETTERS) };
  }
  const text = await readPage(userId, page.url, READ_MS);
  return text === null ? null : { ...page, text: plain(text).slice(0, MOST_LETTERS) };
}

const best = <T>(list: T[], scores: number[], least: number): T[] =>
  list
    .map((item, i) => ({ item, score: scores[i] }))
    .filter(({ score }) => score >= least)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);

// Up to three pages and videos that teach what this lesson teaches, already read. Sometimes there is none.
async function findSources(
  userId: string | null,
  lesson: string,
  { learn, page, video }: SearchWords,
): Promise<Source[]> {
  const results = await Promise.all([
    search(userId, page),
    search(userId, `${video} site:youtube.com`),
    search(userId, learn),
  ]);
  const found = new Map<string, Page>();
  for (const { title, url } of results.flat()) {
    const video = videoOf(url);
    // A channel or a list of videos teaches nothing by itself, and social networks want people to sign in.
    if (!video && /^https?:\/\/([\w-]+\.)*(youtube|youtu|facebook|instagram|linkedin|pinterest|tiktok|twitter|x)\.(com|be)\//.test(url)) continue;
    const key = video ?? url;
    if (!found.has(key)) {
      found.set(key, video ? { title, url: `https://www.youtube.com/watch?v=${video}`, video } : { title, url });
    }
  }
  const all = [...found.values()];
  if (all.length === 0) return [];
  const byTitle = await decideAll(
    userId,
    { wants_to_learn: learn, for_the_lesson: lesson, results: Object.fromEntries(all.map(({ title, url }, i) => [i + 1, `${title} - ${url}`])) },
    all.map((_, i) => ({
      question: `Does result ${i + 1} teach a beginner what is in wants_to_learn, in a way that helps with for_the_lesson?`,
      criteria: ["No, another subject, or only a tool or product.", "Partly.", "Yes, it shows how to do it."],
    })),
  );
  const good = best(all, byTitle, 1);
  const chosen = [...good.filter((p) => p.video).slice(0, 2), ...good.filter((p) => !p.video).slice(0, 2)];
  const texts = (await Promise.all(chosen.map((page) => read(userId, page)))).filter(
    (source) => source !== null && source.text.length >= LEAST_LETTERS,
  ) as Source[];
  if (texts.length === 0) return [];
  // A title promises more than a page keeps: some are only an advertisement or a question.
  const byText = await decideAll(
    userId,
    { wants_to_learn: learn, for_the_lesson: lesson, texts: Object.fromEntries(texts.map(({ text }, i) => [i + 1, text.slice(0, 5_000)])) },
    texts.map((_, i) => ({
      question: `Does text ${i + 1} explain to a beginner how to do what is in wants_to_learn, in a way that helps with for_the_lesson?`,
      criteria: ["No.", "Partly.", "Yes, step by step or with clear advice."],
    })),
  );
  return best(texts, byText, 1).slice(0, 3);
}

const wordsOf = (text: string) => [...text.toLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+/gu)];

// The place where a source says these words. Null when it does not say them.
export function findQuote(quote: string, { text, lines }: Source): Pick<Step, "around" | "at"> | null {
  // Two places joined with dots: the longer one counts.
  const [wanted] = quote.split(/\.{3}|…/).map(wordsOf).sort((a, b) => b.length - a.length);
  if (wanted.length < 3) return null;
  const said = wordsOf(text);
  const from = said.findIndex((_, i) => wanted.every(([word], j) => said[i + j]?.[0] === word));
  if (from < 0) return null;
  const place = said[from].index;
  const around = text.slice(Math.max(0, place - 300), place + quote.length + 500);
  if (!lines) return { around };
  let end = -1;
  const line = lines.find((l) => (end += l.text.length + 1) >= place);
  // A little earlier, so that the sentence is heard from its beginning.
  return { around, at: Math.max(0, Math.floor(line?.start ?? 0) - 2) };
}

// The places in the sources that teach the method, step by step. Our own code looks whether they really stand there.
async function findSteps(
  userId: string | null,
  lesson: string,
  learn: string,
  sources: Source[],
): Promise<Step[]> {
  let best: Step[] = [];
  for (let time = 0; time < 2 && best.length < 3; time++) {
    const { steps } = await askJson<{ steps: RawStep[] }>(
      userId,
      "steps",
      stepsSchema(sources),
      stepsMessages(learn, sources),
    );
    const places = new Set<string>();
    const proved = steps.flatMap(({ step, source, quote }) => {
      const place = findQuote(quote, sources[source - 1]);
      if (!place || places.has(place.around)) return [];
      places.add(place.around);
      return [{ step, source: source - 1, ...place }];
    });
    if (proved.length <= best.length) continue;
    // "Make a list of people" stood in a good page too, but the lesson was about how to write to them.
    const fits = await decideAll(
      userId,
      { wants_to_learn: learn, for_the_lesson: lesson, places: Object.fromEntries(proved.map(({ around }, i) => [i + 1, around])) },
      proved.map((_, i) => ({
        question: `Does place ${i + 1} tell a beginner how to do what is in wants_to_learn, in a way that helps with for_the_lesson?`,
        criteria: ["No, it is about something else.", "Partly.", "Yes, it gives clear advice for it."],
      })),
    );
    const useful = proved.filter((_, i) => fits[i] >= 1);
    if (useful.length > best.length) best = useful;
  }
  // One place alone is no method.
  return best.length > 1 ? best : [];
}

// The app first reads about a topic. No page teaches kabaddi coaches how to plan a practice, but many teach how one plans it, so the second search is wider.
export async function research(
  userId: string | null,
  topic: Topic,
): Promise<{ sources: Source[]; steps: Step[] }> {
  let before: SearchWords | null = null;
  for (let time = 0; time < 2; time++) {
    const words: SearchWords = await askJson(userId, "search", searchSchema, searchMessages(topic, before));
    const sources = await findSources(userId, topic.title, words);
    const steps = sources.length > 0 ? await findSteps(userId, topic.title, words.learn, sources) : [];
    if (steps.length > 0) return { sources, steps };
    before = words;
  }
  return { sources: [], steps: [] };
}
