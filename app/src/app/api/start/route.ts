import { HttpError, handle } from "@/lib/http";
import type { Answer } from "@/lib/interview";
import { languages, type LanguageCode } from "@/lib/languages";
import type { Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import type { BrandMap, Profile } from "@/lib/prompts/profile";
import {
  bringLessonBack,
  type LessonDay,
  type SavedProfile,
  type Versions,
} from "@/lib/saved";
import { createAdminClient } from "@/lib/supabase/admin";

const languageCodes = new Set<string>(languages.map((l) => l.code));

export async function POST(request: Request) {
  return handle(async (userId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }

    const chosen =
      typeof body === "object" && body !== null && "language" in body
        ? (body as { language: unknown }).language
        : undefined;

    if (typeof chosen !== "string" || !languageCodes.has(chosen)) {
      throw new HttpError(400);
    }
    const language = chosen as LanguageCode;

    const admin = createAdminClient();
    const [
      { data: row, error: rowError },
      { data: answers, error: answersError },
      { data: last, error: lastError },
    ] = await Promise.all([
      admin
        .from("profiles")
        .select("language, profile, map, built_from, versions")
        .eq("user_id", userId)
        .maybeSingle(),
      admin
        .from("answers")
        .select("n, round, topic, level, question, answer, skipped, follows")
        .eq("user_id", userId),
      admin
        .from("days")
        .select("day_number, ideas, topic, lesson, resources, feedback, versions")
        .eq("user_id", userId)
        .order("day_number", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (rowError) throw rowError;
    if (answersError) throw answersError;
    if (lastError) throw lastError;

    if (!row) {
      const { error } = await admin
        .from("profiles")
        .upsert({ user_id: userId, language }, { onConflict: "user_id" });
      if (error) throw error;
      return { ok: true };
    }
    if (row.language === language) {
      return { ok: true };
    }

    const { profile, map, built_from } = row as {
      profile: Profile | null;
      map: BrandMap | null;
      built_from: number;
    };
    const day = last as
      | (LessonDay & { ideas: Topic[] | null; feedback: Feedback | null })
      | null;
    const questions = (answers as Answer[]).filter((a) => a.answer === null && !a.skipped);
    const told = answers.length - questions.length;

    const before = row.versions as Versions<SavedProfile>;
    const versions: Versions<SavedProfile> = {
      ...before,
      [row.language]: {
        ...before?.[row.language as LanguageCode],
        // With 0, the profile is still in the language before this one.
        ...(built_from > 0 && { profile, map, built_from }),
        ideas: day?.ideas && !day.topic ? { day_number: day.day_number, ideas: day.ideas } : null,
        questions: questions.map(({ n, round, topic, level, question, follows }) => ({
          n,
          round,
          topic,
          level,
          question,
          follows,
        })),
        told,
      } satisfies SavedProfile,
    };

    const back = versions[language];
    // A step that was marked in the meantime is missing in the old map, so that one is written again too.
    const sameMarks = back?.map?.marks?.id === map?.marks?.id;
    const save = admin
      .from("profiles")
      .update({
        language,
        versions,
        // With 0, the profile is written again in the new language.
        ...(back?.built_from && sameMarks
          ? { profile: back.profile, map: back.map, built_from: back.built_from }
          : { built_from: 0 }),
      })
      .eq("user_id", userId)
      .eq("language", row.language);
    // A fact that was taken out in the meantime would come back.
    const { data: saved, error: saveError } = await (profile?.made
      ? save.eq("profile->>made", profile.made)
      : save
    ).select("user_id");
    if (saveError) throw saveError;
    if (saved.length === 0) {
      throw new Error("The profile changed while a language was chosen");
    }

    // Questions that wait for an answer, and ideas that nobody has chosen from yet, are in the old language.
    const { error: waitingError } = await admin
      .from("answers")
      .delete()
      .eq("user_id", userId)
      .is("answer", null)
      .eq("skipped", false);
    if (waitingError) throw waitingError;
    const { error: ideasError } = await admin
      .from("days")
      .delete()
      .eq("user_id", userId)
      .is("topic", null);
    if (ideasError) throw ideasError;

    if (back && back.told === told && back.questions.length > 0) {
      const { error } = await admin
        .from("answers")
        .upsert(
          back.questions.map((question) => ({ user_id: userId, ...question })),
          { onConflict: "user_id,n", ignoreDuplicates: true },
        );
      if (error) throw error;
    }
    if (back?.ideas) {
      const { error } = await admin
        .from("days")
        .upsert(
          { user_id: userId, ...back.ideas },
          { onConflict: "user_id,day_number", ignoreDuplicates: true },
        );
      if (error) throw error;
    }

    // Whoever has handed in work decides alone whether the lesson changes, and gets a button for it.
    const lesson = day?.versions?.[language];
    if (day?.lesson && !day.feedback && lesson) {
      await bringLessonBack(userId, day, lesson);
    }

    return { ok: true };
  });
}
