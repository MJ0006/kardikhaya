import type { Answer } from "./interview";
import type { LanguageCode } from "./languages";
import type { Page } from "./pick";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import type { BrandMap, Profile } from "./prompts/profile";
import { createAdminClient } from "./supabase/admin";

// What the app wrote in one language is kept when they choose another one. Going back is then free, for them and for us.
export type Versions<T> = Partial<Record<LanguageCode, T>> | null;

export type SavedProfile = {
  profile?: Profile | null;
  map?: BrandMap | null;
  // 0: it still has a fact that was taken out in another language, so it is written again.
  built_from?: number;
  // Three ideas that nobody has chosen from yet.
  ideas: { day_number: number; ideas: Topic[] } | null;
  // Questions without an answer, and how many others there were. After a new answer they no longer fit.
  questions: Pick<Answer, "n" | "round" | "topic" | "level" | "question" | "follows">[];
  told: number;
};

export type SavedLesson = { topic: Topic; lesson: Lesson; resources: Page[] };

export type LessonDay = {
  day_number: number;
  topic: Topic | null;
  lesson: Lesson | null;
  resources: Page[] | null;
  versions: Versions<SavedLesson>;
};

export function withLesson({ topic, lesson, resources, versions }: LessonDay): Versions<SavedLesson> {
  if (!topic || !lesson?.language) return versions;
  return { ...versions, [lesson.language]: { topic, lesson, resources: resources ?? [] } };
}

// The lesson that is there changes places with the one in this language.
export async function bringLessonBack(
  userId: string,
  day: LessonDay,
  { topic, lesson, resources }: SavedLesson,
): Promise<void> {
  const { error } = await createAdminClient()
    .from("days")
    .update({ topic, lesson, resources, versions: withLesson(day) })
    .eq("user_id", userId)
    .eq("day_number", day.day_number)
    .eq("lesson->>language", day.lesson?.language);
  if (error) throw error;
}

// The same wrong facts as they stand in the profiles of the other languages. Old ideas may still be in one of those.
export const factsFromSentences = (versions: Versions<SavedProfile>, sentences: string[]): string[] =>
  Object.values(versions ?? {}).flatMap(({ profile }) =>
    (profile?.facts ?? []).filter((_, i) =>
      profile?.said?.[i]?.split("\n").some((sentence) => sentences.includes(sentence)),
    ),
  );
