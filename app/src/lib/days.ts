import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import type { Profile } from "./prompts/profile";

export type Applied = "no" | "partly" | "yes";

// "waiting" means that the work was sent and has no feedback yet.
export function isAccepted(day: {
  feedback?: { applied: Applied | "waiting" } | null;
}): boolean {
  return day.feedback?.applied === "partly" || day.feedback?.applied === "yes";
}

export const STAGES = 4;

// Where a day stands: 1 choose, 2 learn and do, 3 feedback, 4 tell others, 5 all done.
export function dayStage(day: {
  topic: unknown;
  feedback: { applied: Applied | "waiting" } | null;
  posts: unknown;
}): number {
  if (!day.topic) return 1;
  if (!day.feedback) return 2;
  if (!isAccepted(day)) return 3;
  return day.posts ? 5 : 4;
}

// Was a fact taken out of the profile after this lesson was written? Then the lesson may still tell it.
export const hasOldFacts = (lesson: Lesson, removed: Profile["removed"] | null) =>
  (lesson.removed ?? 0) < (removed?.length ?? 0);

// did: how sure it is, from 0 to 1, that they did something for the task. In 34 tests, empty words had 0.14 at most and real work 0.69 at least.
export function verdict(did: number, partly: number, yes: number): Applied {
  if (did < 0.4) return "no";
  return yes >= partly ? "yes" : "partly";
}

// Ideas and topics keep a copy of their project, with the facts in it. An idea that works on a wrong fact goes, and the others lose the wrong part of their copy.
export function withoutFacts(
  { ideas, topic }: { ideas: Topic[] | null; topic: Topic | null },
  wrong: string[],
): { ideas: Topic[] | null; topic: Topic | null } {
  const clean = (idea: Topic): Topic => {
    const experience = wrong.reduce((text, fact) => text.replace(fact, ""), idea.about.experience);
    return { ...idea, about: { ...idea.about, experience: experience.replace(/ {2,}/g, " ").trim() } };
  };
  return {
    ideas: ideas && ideas.filter((idea) => !wrong.includes(idea.gap)).map(clean),
    topic: topic && clean(topic),
  };
}

export function ideaList<T extends { title: string }>(
  days: {
    day_number: number;
    ideas?: T[] | null;
    topic?: { title: string; first_title?: string } | null;
  }[],
): T[] {
  const used = new Set<string>();
  for (const day of days) {
    if (day.topic?.title) used.add(day.topic.title);
    if (day.topic?.first_title) used.add(day.topic.first_title);
  }

  const sorted = [...days].sort((a, b) => b.day_number - a.day_number);
  const out: T[] = [];
  for (const day of sorted) {
    for (const idea of day.ideas ?? []) {
      if (!used.has(idea.title)) {
        out.push(idea);
      }
    }
  }
  return out;
}
