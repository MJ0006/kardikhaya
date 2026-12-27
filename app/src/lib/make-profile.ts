import { factsFrom } from "./facts";
import { fixedQuestions, type Answer } from "./interview";
import {
  ownPhrases,
  profileMessages,
  profileSchema,
  withoutRemoved,
  type BrandType,
  type Facts,
  type Profile,
  type Project,
  type RawProfile,
} from "./prompts/profile";
import { askJson, judge } from "./sarvam";

const QUESTIONS = {
  about:
    "Does it say who they are, what they do for a living or most of the day, or the best thing they have done?",
  known: "Does it show something that they can do well?",
  gaps: "Does it name something that they cannot do yet, do not understand, find hard to do, or do not dare to do?",
  goal: "Does it say what they want to do, learn or reach from now on, or whom they want to help?",
  tried:
    "Does it tell how something that they did went wrong, brought them too little, or was stopped or deleted? What they changed afterwards does not count.",
};
type List = keyof typeof QUESTIONS;
const LISTS = Object.keys(QUESTIONS) as List[];

// How sure Prism is, from 0 to 1, that a fact belongs into each list, and the number of its project.
export type Sorted = Record<List, number> & { project: number | null };

// The facts go into the lists as they are. A model that wrote them again changed them, and one that picked them by number took wrong ones.
async function sortFacts(
  userId: string | null,
  facts: string[],
  projects: { name: string; for_whom: string }[],
): Promise<Sorted[]> {
  const works = {
    ...Object.fromEntries(projects.map((p, i) => [`${i}`, `${p.name}, for ${p.for_whom}`])),
    none: "None of these.",
  };
  const answers = await judge(
    userId,
    { facts_about_one_person: facts },
    Object.fromEntries(
      facts.flatMap((fact, i) => {
        const about = `"${fact}" Here "you" is this person.`;
        return [
          ...LISTS.map((list) => [
            `${list}_${i}`,
            { type: "noul", instructions: `${about} ${QUESTIONS[list]}` },
          ]),
          [
            `project_${i}`,
            { type: "choice", instructions: `${about} Which work does it tell about?`, criteria: works },
          ],
        ];
      }),
    ),
  );
  return facts.map((_, i) => {
    const sure = (list: List) => {
      const answer = answers[`${list}_${i}`];
      return answer?.type === "noul" ? answer.noul : 0;
    };
    const work = answers[`project_${i}`];
    return {
      about: sure("about"),
      known: sure("known"),
      gaps: sure("gaps"),
      goal: sure("goal"),
      tried: sure("tried"),
      project: work?.type === "choice" && work.choice !== "none" ? Number(work.choice) : null,
    };
  });
}

const NAME_QUESTIONS = Object.values(fixedQuestions.direction).map((questions) => questions[1]);
const BRANDS: Record<BrandType, string> = {
  personal: "Their own name.",
  company: "The name of a business, shop, site or channel.",
  both: "Both, their own name and the name of a business.",
  none: "They did not say, or do not know yet.",
};

// Only their own answer to this one question. Next to other facts, "my boutique" became "both", and "My own name." told back without its question became "none".
export async function brandOf(userId: string | null, answers: Answer[]): Promise<BrandType> {
  const told = answers.find((a) => NAME_QUESTIONS.includes(a.question));
  if (!told) return "none";
  const { brand } = await judge(
    userId,
    { question: told.question, answer: told.notes ?? told.answer },
    {
      brand: {
        type: "choice",
        instructions: "By which name does this person want to be known?",
        criteria: BRANDS,
      },
    },
  );
  return brand?.type === "choice" ? (brand.choice as BrandType) : "none";
}

// What they only use belongs to somebody else. Whoever has nothing of their own gets their main activity.
export function worksOf(raw: RawProfile): RawProfile["projects"] {
  return raw.projects.some((p) => p.whose === "their own")
    ? raw.projects
    : [{ ...raw.main_activity, whose: "their own" }, ...raw.projects];
}

export function toProfile(
  raw: RawProfile,
  { facts, phrases }: Pick<Facts, "facts" | "phrases">,
  sorted: Sorted[],
  brand: BrandType,
): Profile {
  const all = facts.map((fact, i) => ({ fact, i, ...sorted[i] }));
  const best = (list: List, limit: number, most: number) =>
    all
      .filter((f) => f[list] >= limit)
      .sort((a, b) => b[list] - a[list])
      .slice(0, most);
  // "You are a retired teacher" sounds a little like a difficulty, but more like an introduction.
  const home = (list: "known" | "gaps" | "goal", most: number) =>
    best(list, 0.75, all.length)
      .filter((f) => f[list] >= Math.max(f.about, f.known, f.gaps, f.goal))
      .slice(0, most)
      .map((f) => f.fact);
  const gaps = home("gaps", 5);
  const goal = home("goal", 3);
  const about = best("about", 0.75, 4).sort((a, b) => a.i - b.i);
  const projects = worksOf(raw)
    .map(({ name, for_whom, whose }, i) => ({
      whose,
      name,
      for_whom,
      experience: all.filter((f) => f.project === i).map((f) => f.fact).join(" "),
    }))
    .filter((p) => p.whose === "their own")
    .map(({ name, for_whom, experience }): Project => ({ name, for_whom, experience }));
  const told = projects.filter(
    (p, i) => p.experience && projects.findIndex((q) => q.name === p.name) === i,
  );
  return {
    facts,
    first_name: raw.first_name,
    summary: [...new Set([...about.map((f) => f.fact), ...goal.slice(0, 2)])].join(" "),
    projects: (told.length > 0 ? told : projects).slice(0, 4),
    known: home("known", 6),
    // The ideas need at least one.
    gaps: gaps.length > 0 ? gaps : best("gaps", 0, 1).map((f) => f.fact),
    tried: best("tried", 0.85, 5).map((f) => f.fact),
    interests: raw.interests,
    goal: goal.join(" "),
    skill_focus: raw.skill_focus,
    brand,
    phrases,
  };
}

// What the facts are about, and where each one belongs.
async function profileFrom(
  userId: string | null,
  languageName: string,
  answers: Answer[],
  told: Facts,
  removed: string[],
): Promise<Profile> {
  const [raw, brand] = await Promise.all([
    askJson<RawProfile>(
      userId,
      "profile",
      profileSchema,
      profileMessages(languageName, answers[0], told.facts),
    ),
    brandOf(userId, answers),
  ]);
  const sorted = await sortFacts(userId, told.facts, worksOf(raw));
  return {
    ...toProfile(raw, told, sorted, brand),
    said: told.said,
    removed,
    made: crypto.randomUUID(),
  };
}

// Everything they told, except what was not right before.
export async function makeProfile(
  userId: string | null,
  languageName: string,
  answers: Answer[],
  removed: string[] = [],
): Promise<Profile> {
  const left = withoutRemoved(answers, removed);
  const told = await factsFrom(userId, languageName, left);
  return profileFrom(userId, languageName, left, told, removed);
}

// What stays when some facts are not right. The others keep their words, because writing them again could bring new mistakes.
export function takeOut(
  { facts = [], said = [], phrases, removed = [] }: Profile,
  answers: Answer[],
  wrong: string[],
): { left: Answer[]; told: Facts; removed: string[] } {
  const gone = [
    ...removed,
    ...facts.flatMap((fact, i) => (wrong.includes(fact) ? said[i].split("\n") : [])),
  ];
  const left = withoutRemoved(answers, gone);
  const stays = facts.map((_, i) => !said[i].split("\n").some((sentence) => gone.includes(sentence)));
  return {
    left,
    told: {
      facts: facts.filter((_, i) => stays[i]),
      said: said.filter((_, i) => stays[i]),
      phrases: ownPhrases(phrases, left),
    },
    removed: gone,
  };
}

export async function correctProfile(
  userId: string | null,
  languageName: string,
  profile: Profile,
  answers: Answer[],
  wrong: string[],
): Promise<Profile> {
  const { left, told, removed } = takeOut(profile, answers, wrong);
  return profileFrom(userId, languageName, left, told, removed);
}
