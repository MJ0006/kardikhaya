import { hasGaps } from "./check-work";
import { cutTo, LIMITS, secondsOf, trimShots, type Shot } from "./fit";
import { inEnglish } from "./in-english";
import { hasOtherLetters, hasOwnLetters } from "./languages";
import {
  NAMES_AT_ONCE,
  namesMessages,
  namesSchema,
  postsMessages,
  postsSchema,
  recordedParts,
  videoMessages,
  videoSchema,
  type Posts,
  type RawNames,
  type RawPosts,
  type RawVideo,
  type Source,
  type Video,
} from "./prompts/content";
import { tidy } from "./prompts/feedback";
import { askJson, judge } from "./sarvam";

const KINDS = {
  happened: "It tells what the writer did, or what happened.",
  wish: "It tells what the writer wanted to learn, or what that is good for.",
  tip: "It tells the readers what they can do.",
  question: "It asks the readers something.",
};

// One by one, because a true sentence next to an untrue one says nothing about it.
export const sentences = (text: string) =>
  tidy(text).split(/(?<=[^.][.!?।॥])(?<!\b(?:Rs|No|Mr|Mrs|Dr)\.)\s+/);

// English texts said "my neighbour somebody" without the brackets, and other languages kept them.
const nobodyNamed = (languageName: string) => (languageName === "English" ? "[somebody]" : "somebody");

type Sentence = { text: string; happened: boolean };
type Checked = {
  kept: Sentence[];
  // Was a sentence about what they did taken out? What is left may make no sense alone.
  broken: boolean;
};

const join = (list: Sentence[]) => list.map(({ text }) => text).join(" ");
const tells = ({ kept }: Checked) => kept.some(({ happened }) => happened);

// Nearly all made-up sentences had 0.54 at most, and only a few true ones had less.
const SURE = 0.55;

// Takes out every sentence that tells something the work does not tell. Asked for whole texts, the judge found 4 of 17 made-up ones, and it reads English better than other languages.
export async function onlyTrue<T extends string>(
  userId: string | null,
  { topic, work, task, done, oneLine, firstName }: Source,
  texts: Record<T, string>,
): Promise<Record<T, Checked>> {
  const names = Object.keys(texts) as T[];
  const all = [...new Set(names.flatMap((name) => sentences(texts[name])))];
  const [who, did, asked, english] = await inEnglish(userId, "English", [
    `${firstName} ${oneLine} ${topic.about.name}, ${topic.about.for_whom}`,
    work,
    task,
    all,
  ] as const);
  const answers = await judge(
    userId,
    { who_i_am: who, what_i_did: did, ...(done && { finished_task: asked }) },
    Object.fromEntries(
      english.flatMap((sentence, i) => [
        [
          `kind_${i}`,
          { type: "choice" as const, instructions: `What kind of sentence is this: "${sentence}"?`, criteria: KINDS },
        ],
        [
          `told_${i}`,
          {
            type: "noul" as const,
            instructions: `${done ? "Do what_i_did or finished_task" : "Does what_i_did"} tell this: "${sentence}"?`,
          },
        ],
      ]),
    ),
  );
  const checked = new Map(
    all.map((text, i) => {
      const kind = answers[`kind_${i}`];
      const told = answers[`told_${i}`];
      const happened = kind?.type === "choice" && kind.choice === "happened";
      const isTrue = told?.type === "noul" && told.noul >= SURE;
      return [text, { happened, keep: !happened || isTrue }];
    }),
  );
  const check = (text: string): Checked => {
    const list = sentences(text).map((one) => ({ text: one, ...checked.get(one)! }));
    return {
      kept: list.filter(({ keep }) => keep).map(({ text, happened }) => ({ text, happened })),
      broken: list.some(({ keep }) => !keep),
    };
  };
  return Object.fromEntries(names.map((name) => [name, check(texts[name])])) as Record<T, Checked>;
}

// Asked for one language, the model sometimes answers in another one, or leaves the word for a name as it is.
export async function inLanguage<T>(languageName: string, ask: () => Promise<T>): Promise<T> {
  const raw = await ask();
  const text = JSON.stringify(raw);
  const isMixed =
    hasOtherLetters(languageName, text) ||
    !hasOwnLetters(languageName, text) ||
    text.includes(nobodyNamed(languageName));
  const best = isMixed ? await ask() : raw;
  return JSON.parse(JSON.stringify(best).replaceAll("[somebody]", "somebody"));
}

// Bounded, because a long text without an @ would hold up the server.
const EMAIL = /[\p{L}\d._%+-]{1,64}@[\p{L}\d-]{1,63}(?:\.[\p{L}\d-]{1,63}){1,5}/gu;
const PHONE = /(?<!\d)(?:\+\d{1,3}(?:[\s-]?\d{2,5}){2,4}|0?[6-9]\d{4}[\s-]?\d{5}|0?[6-9]\d{2}[\s-]\d{3}[\s-]\d{4})(?!\d)/g;

// A photo of an email shows the address of the customer. Our own code finds these, so no model can miss one.
export const withoutContacts = (text: string) =>
  text
    .replace(EMAIL, "an email address")
    // "600 +180 780" is a sum.
    .replace(PHONE, (found) => (found.replace(/\D/g, "").length >= 10 ? "a phone number" : found));

// "Ali" is not "Alisha". In Indian scripts a name grows an ending.
const isOwnName = (name: string, firstName: string) =>
  firstName !== "" &&
  name
    .split(/[\s.]+/)
    .some((word) =>
      /^[a-z]/i.test(word) ? word.toLowerCase() === firstName.toLowerCase() : word.startsWith(firstName),
    );

const MOST_ROUNDS = 4;

// Posts are public, and a customer did not agree to stand in them. Told to leave names out, the model kept them.
export async function withoutNames(userId: string | null, source: Source): Promise<Source> {
  const { topic, lesson, task, languageName, firstName } = source;
  // What they typed themselves. Our own lesson names nobody.
  const texts = {
    work: source.work,
    task: task === lesson.task ? "" : task,
    title: topic.own ? topic.title : "",
  };
  let left = Object.fromEntries(
    Object.entries(texts).map(([name, text]) => [name, withoutContacts(text)]),
  ) as typeof texts;
  // One answer has room for four names, and somebody wrote to six buyers.
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const names = await namesIn(userId, Object.values(left).filter(Boolean).join("\n\n"), firstName);
    left = Object.fromEntries(
      Object.entries(left).map(([key, text]) => [key, withNobody(text, names, languageName)]),
    ) as typeof texts;
    if (names.length < NAMES_AT_ONCE) break;
  }
  return {
    ...source,
    work: left.work,
    task: left.task || task,
    topic: left.title ? { ...topic, title: left.title } : topic,
  };
}

async function namesIn(userId: string | null, work: string, firstName: string): Promise<string[]> {
  const raw = await askJson<RawNames>(userId, "names", namesSchema, namesMessages(work));
  const found = [...new Set(Object.values(raw).map((name) => name.trim()))].filter(
    (name) => name.length > 1 && work.includes(name) && !isOwnName(name, firstName),
  );
  if (found.length === 0) return [];
  // The model also finds "he", "madam" and "my mother". They had 0.59 at most, and names 0.97 at least.
  const answers = await judge(
    userId,
    { text: work },
    Object.fromEntries(
      found.map((name, i) => [
        `q${i}`,
        {
          type: "noul" as const,
          instructions: `Is "${name}" in this text a person's own name, such as Meera, Rao ji or Mr. Khan, and not a word such as he, madam, mother or customer?`,
        },
      ]),
    ),
  );
  return found.filter((_, i) => {
    const answer = answers[`q${i}`];
    return answer?.type === "noul" && answer.noul >= 0.8;
  });
}

const withNobody = (work: string, names: string[], languageName: string) =>
  names
    .sort((a, b) => b.length - a.length)
    .reduce(
      (text, name) =>
        text.replace(
          new RegExp(`(?<![\\p{L}\\p{M}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`, "gu"),
          nobodyNamed(languageName),
        ),
      work,
    );

// Their work says too little: "3, Rui" gives no post.
export class TooLittle extends Error {}

// Their work still has gaps, such as "Hi {Name}". The posts said that this email was sent, 6 times in 6, and still 1 time in 9 when they were told that it is a draft.
export class Unfinished extends Error {}

async function readySource(userId: string | null, given: Source): Promise<Source> {
  const [source, gaps] = await Promise.all([withoutNames(userId, given), hasGaps(userId, given.work)]);
  if (gaps) throw new Unfinished();
  return source;
}

export const TRIES = 2;

export async function makePosts(userId: string | null, given: Source): Promise<Posts> {
  const source = await readySource(userId, given);
  for (let i = 0; i < TRIES; i++) {
    const raw = await inLanguage(source.languageName, () =>
      askJson<RawPosts>(userId, "posts", postsSchema, postsMessages(source)),
    );
    const checked = await onlyTrue(userId, source, raw);
    const { what_i_did, x_post, thread_1, thread_2, thread_3, threads, instagram_caption, image_text } =
      checked;
    // Something true about what they did, for each text that lost a part of it.
    const told = [what_i_did, thread_2, x_post, image_text].filter(tells);
    const best = told.find(({ broken }) => !broken) ?? told[0];
    if (!best) continue;
    const base = join(best.kept);
    const whole = (one: Checked) =>
      tells(one) && !one.broken
        ? join(one.kept)
        : [base, join(one.kept.filter(({ happened }) => !happened))].filter(Boolean).join(" ");
    return {
      x_post: cutTo(LIMITS.x_post, whole(x_post)),
      x_thread: [join(thread_1.kept), whole(thread_2), join(thread_3.kept)]
        .filter(Boolean)
        .map((text) => cutTo(LIMITS.x_thread, text)),
      threads: cutTo(LIMITS.threads, whole(threads)),
      instagram_caption: cutTo(LIMITS.instagram_caption, whole(instagram_caption)),
      image_text: cutTo(LIMITS.image_text, tells(image_text) ? join(image_text.kept) : base),
    };
  }
  throw new TooLittle();
}

// Which of their recordings one sees while each sentence is said. Nothing is offered that they did not record.
async function pictures(userId: string | null, parts: string[], said: string[]): Promise<(string | null)[]> {
  if (parts.length < 2) return said.map(() => parts[0] ?? null);
  const criteria = Object.fromEntries(parts.map((part, i) => [`part_${i}`, part]));
  const answers = await judge(
    userId,
    { what_i_say_in_my_video: said.join(" ") },
    Object.fromEntries(
      said.map((sentence, i) => [
        `q${i}`,
        {
          type: "choice" as const,
          instructions: `Which of my recordings fits best to this sentence: "${sentence}"?`,
          criteria,
        },
      ]),
    ),
  );
  return said.map((_, i) => {
    const answer = answers[`q${i}`];
    return answer?.type === "choice" ? parts[Number(answer.choice.slice("part_".length))] : null;
  });
}

// Sentences with the same picture are one shot.
export async function shotsOf(userId: string | null, recorded: string | null, said: string[]): Promise<Shot[]> {
  const shown = await pictures(userId, recordedParts(recorded), said);
  const shots: Omit<Shot, "seconds">[] = [];
  said.forEach((say, i) => {
    const last = shots.at(-1);
    if (last && last.show === shown[i]) last.say += ` ${say}`;
    else shots.push({ show: shown[i], say });
  });
  return shots.map((shot) => ({ ...shot, seconds: secondsOf(shot.say) }));
}

export async function makeVideo(userId: string | null, given: Source): Promise<Video> {
  const source = await readySource(userId, given);
  for (let i = 0; i < TRIES; i++) {
    const raw = await inLanguage(source.languageName, () =>
      askJson<RawVideo>(userId, "video", videoSchema, videoMessages(source)),
    );
    const { say_1, say_2, say_3 } = await onlyTrue(userId, source, raw);
    if (!tells(say_2)) continue;
    const story = await shotsOf(userId, source.recorded, say_2.kept.map(({ text }) => text));
    const talk = (one: Checked): Shot[] => {
      const say = join(one.kept);
      return say === "" ? [] : [{ show: null, say, seconds: secondsOf(say) }];
    };
    return { shots: trimShots([...talk(say_1), ...story, ...talk(say_3)]) };
  }
  throw new TooLittle();
}
