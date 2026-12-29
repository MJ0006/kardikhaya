import { inEnglish } from "./in-english";
import { hasOtherLetters, hasOwnLetters } from "./languages";
import { inventsResults, isTooMuch, misusesNumbers, pickIdeas, type Page } from "./pick";
import { system } from "./prompts/common";
import {
  ideasMessages,
  ideasSchema,
  ownTopicMessages,
  withProject,
  type Idea,
  type Topic,
} from "./prompts/ideas";
import {
  addsUp,
  isAboutPrice,
  isMixedUp,
  lessonMessages,
  lessonSchema,
  repeats,
  toLesson,
  type Lesson,
  type RawLesson,
} from "./prompts/lesson";
import type { BrandMap, Profile } from "./prompts/profile";
import { askJson, decide } from "./sarvam";
import { research } from "./sources";
import { LimitError } from "./spend";
import { makeParts } from "./teach";
import { search } from "./treg";

// Three ideas, the best first. After the first day, the first one goes on from the last feedback: as one line among many in the prompt, it was forgotten in 6 of 6 tests.
export async function makeIdeas(
  userId: string | null,
  languageName: string,
  profile: Profile,
  map: BrandMap,
  pastTopics: string[],
  nextFocus: string | null,
): Promise<Topic[]> {
  const [next, ideas] = await Promise.all([
    nextFocus &&
      inEnglish(userId, languageName, nextFocus).then((wish) =>
        topicFrom(userId, languageName, profile, map, wish),
      ),
    freshIdeas(userId, languageName, profile, map, pastTopics),
  ]);
  return next ? [next, ...ideas.filter((idea) => idea.title !== next.title)].slice(0, 3) : ideas;
}

async function freshIdeas(
  userId: string | null,
  languageName: string,
  profile: Profile,
  map: BrandMap,
  pastTopics: string[],
): Promise<Topic[]> {
  const found = await search(userId, map.trend_phrase);
  const { ideas } = await askJson<{ ideas: Idea[] }>(
    userId,
    "ideas",
    ideasSchema(map.pillars.map((p) => p.name), profile.gaps, profile.projects, 5),
    ideasMessages(
      languageName,
      profile,
      map,
      pastTopics,
      found.map((page) => page.title),
    ),
  );
  const picked = await pickIdeas(userId, ideas, profile.tried, pastTopics);
  return picked.map((idea) => withProject(idea, profile.projects));
}

// For topics that do not belong to the brand map.
export const OTHER_PILLAR = "";

// The title stays as they wrote it.
export async function makeOwnTopic(
  userId: string | null,
  languageName: string,
  profile: Profile,
  map: BrandMap,
  wish: string,
): Promise<Topic> {
  return { ...(await topicFrom(userId, languageName, profile, map, wish)), title: wish, own: true };
}

// The same thing to learn, after a fact was taken out. The title, the reason and the project come from the corrected profile, because each of them could still tell the wrong fact.
export async function correctTopic(
  userId: string | null,
  languageName: string,
  profile: Profile,
  map: BrandMap,
  { learn, title, own, first_title = title }: Topic,
): Promise<Topic> {
  const wish = await inEnglish(userId, languageName, own ? title : learn);
  const topic = await topicFrom(userId, languageName, profile, map, wish);
  return { ...topic, ...(own && { title, own }), first_title };
}

// A topic out of one sentence.
async function topicFrom(
  userId: string | null,
  languageName: string,
  profile: Profile,
  map: BrandMap,
  wish: string,
): Promise<Topic> {
  const pillars = map.pillars.map((p) => p.name);
  // Asked first, because the text model always finds a link to the profile, and then teaches the wrong thing.
  const { score } = await decide(
    userId,
    { wants_to_learn: wish, goal: profile.goal, main_topics: pillars, projects: profile.projects },
    "Does what this person wants to learn have to do with their goal, main topics or projects?",
    ["No, it is about another part of life.", "A little.", "Yes."],
  );
  const fits = score >= 1;
  const { ideas } = await askJson<{ ideas: Idea[] }>(
    userId,
    "own_topic",
    ideasSchema(pillars, profile.gaps, profile.projects, 1),
    ownTopicMessages(languageName, fits ? profile : null, fits ? map : null, wish),
  );
  const topic = withProject(ideas[0], profile.projects);
  if (fits) return topic;
  return {
    ...topic,
    pillar: OTHER_PILLAR,
    why_you: "",
    about: { name: wish, for_whom: profile.first_name || "you", experience: "" },
  };
}

// Is this idea, which the app wrote, from before a change of language? Hindi and Marathi look the same here.
export const isInOldLanguage = (languageName: string, { title }: Topic) =>
  hasOtherLetters(languageName, title) || !hasOwnLetters(languageName, title);

// The title and what they learn, in the language that they chose now. The page shows the first, and the feedback reads both.
export async function renameTopic(
  userId: string | null,
  languageName: string,
  topic: Topic,
): Promise<Topic> {
  const { title, learn } = topic;
  const first_title = topic.first_title ?? title;
  const english = await inEnglish(userId, languageName, { title, learn });
  if (languageName === "English") return { ...topic, ...english, first_title };
  const text = { type: "string" };
  const now = await askJson<{ title: string; learn: string }>(
    userId,
    "title",
    {
      type: "object",
      properties: { title: text, learn: text },
      required: ["title", "learn"],
      additionalProperties: false,
    },
    [
      system(languageName),
      {
        role: "user",
        content: `<lesson>
${JSON.stringify(english)}
</lesson>

Say the same in ${languageName}:
- title: the title of this lesson, as short as in <lesson>.
- learn: what one learns in it, as short as in <lesson>.`,
      },
    ],
  );
  return { ...topic, ...now, first_title };
}

// A lesson is written again when it is in the wrong language, when the sum of its price is wrong, when its task is too much for one sitting, or when its example says the method once more or invents a result. After the fourth time, or when the check itself fails, the lesson counts as it is.
async function writeLesson(
  userId: string | null,
  languageName: string,
  topic: Topic,
  profile: Profile,
  method: string[],
  lastFeedback: string | null,
  aboutInvesting: boolean,
): Promise<Lesson> {
  const write = () =>
    askJson<RawLesson>(
      userId,
      "lesson",
      lessonSchema(topic),
      lessonMessages(languageName, topic, profile, method, lastFeedback, aboutInvesting),
    );
  const about_price = isAboutPrice(topic);
  let raw = await write();
  try {
    for (let again = 0; again < 3; again++) {
      const lesson = toLesson(raw, method);
      const wrong =
        isMixedUp(languageName, lesson) ||
        (about_price
          ? !addsUp(raw.sum ?? "", raw.example) ||
            (await misusesNumbers(userId, topic, lesson.paragraphs[2]))
          : repeats(lesson.paragraphs[2], method) ||
            (await isTooMuch(userId, lesson)) ||
            (topic.about.experience !== "" &&
              (await inventsResults(userId, topic, lesson.paragraphs[2]))));
      if (!wrong) break;
      raw = await write();
    }
  } catch (error) {
    console.error(error);
  }
  return { ...toLesson(raw, method), ...(about_price && { about_price }) };
}

// First the sources, then the method out of them, then the example and the task out of the method. Written side by side, no lesson had ever seen a source.
export async function makeLesson(
  userId: string | null,
  languageName: string,
  topic: Topic,
  profile: Profile,
  lastFeedback: string | null,
): Promise<{ lesson: Lesson; resources: Page[] }> {
  // Everything the prompts show. search_phrase is English already, and our code reads it.
  // The old title could bring back a wrong fact, or the old language.
  const { search_phrase, ...idea } = { ...topic, first_title: undefined, own: undefined };
  const { summary, known, goal, phrases } = profile;
  const person = { summary, known, goal, phrases };
  const prepare = async () => {
    const now = await inEnglish(userId, languageName, { idea, person, lastFeedback });
    const what = { ...now.idea, search_phrase };
    // Without sources the lesson is still a lesson, so a failed search never stops it.
    const found = await research(userId, what).catch((error) => {
      if (error instanceof LimitError) throw error;
      console.error(error);
      return { sources: [], steps: [] };
    });
    return { now, what, ...found };
  };
  // Side by side, because the search does not need to know it.
  const [{ score }, { now, what, sources, steps }] = await Promise.all([
    decide(
      userId,
      { title: topic.title, learn: topic.learn, line_of_work: topic.trade },
      "Does this lesson deal with crypto, coins, airdrops, test nets, shares, funds or any other investment?",
      ["No.", "Partly.", "Yes."],
    ),
    prepare(),
  ]);
  const aboutInvesting = score >= 1;
  // A topic from another part of life has nothing to do with their goal.
  const own = what.about.experience !== "";
  const { goal_link, parts } = await makeParts(
    userId,
    languageName,
    what,
    own ? now.person.goal : "",
    own ? now.person.known : [],
    steps,
    aboutInvesting,
  );
  const lesson = await writeLesson(
    userId,
    languageName,
    what,
    { ...profile, ...now.person },
    parts.map((part) => part.teach),
    now.lastFeedback,
    aboutInvesting,
  );
  return {
    resources: sources.map(({ title, url, video }) => ({ title, url, ...(video && { video }) })),
    lesson: { ...lesson, parts, ...(goal_link && { goal_link }), about_investing: aboutInvesting },
  };
}
