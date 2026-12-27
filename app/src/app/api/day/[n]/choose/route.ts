import { ideaList, isAccepted } from "@/lib/days";
import { clean, HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import { isInOldLanguage, makeLesson, makeOwnTopic, renameTopic } from "@/lib/make-day";
import { nextStep, type Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import type { Lesson } from "@/lib/prompts/lesson";
import { withEdits, type BrandMap, type Profile } from "@/lib/prompts/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_TITLE = 200;

function parseDayNumber(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) ? num : null;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = parseDayNumber(rawN);
    if (n === null) {
      throw new HttpError(400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new HttpError(400);
    }

    const rawTitle = (body as Record<string, unknown>).title;
    if (typeof rawTitle !== "string") {
      throw new HttpError(400);
    }
    const title = clean(rawTitle);
    if (title.length === 0 || title.length > MAX_TITLE) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: row, error: profileError } = await supabase
      .from("profiles")
      .select("language, profile, map, skill_edit, goal_edit")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!row || !row.profile || !row.map) {
      throw new HttpError(409);
    }

    const { data: dayRows, error: daysError } = await supabase
      .from("days")
      .select("day_number, ideas, topic, lesson, feedback")
      .eq("user_id", userId)
      .order("day_number", { ascending: true });
    if (daysError) throw daysError;

    const days = (dayRows ?? []) as {
      day_number: number;
      ideas: Topic[] | null;
      topic: Topic | null;
      lesson: Lesson | null;
      feedback: Feedback | null;
    }[];
    const day = days.find((d) => d.day_number === n);
    if (!day) {
      throw new HttpError(409);
    }

    const lang = languages.find((l) => l.code === row.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${row.language}`);
    }

    const oldLanguage = day.lesson?.language;
    // An accepted day stays as it was, also after a change of language.
    if (day.lesson !== null && (oldLanguage === lang.code || isAccepted(day))) {
      return { ok: true };
    }

    const profile = withEdits(row.profile as Profile, row);
    const map = row.map as BrandMap;
    const admin = createAdminClient();

    let topic = day.topic;
    let isOld = Boolean(oldLanguage);
    if (!topic) {
      const match = ideaList(days).find((idea) => idea.title === title);
      isOld = match !== undefined && isInOldLanguage(lang.name, match);
      const chosen =
        match ?? (await makeOwnTopic(userId, lang.name, profile, map, title));

      const { error: topicError } = await admin
        .from("days")
        .update({ topic: chosen })
        .eq("user_id", userId)
        .eq("day_number", n)
        .is("topic", null);
      if (topicError) throw topicError;

      const { data: savedDay, error: reloadError } = await supabase
        .from("days")
        .select("topic")
        .eq("user_id", userId)
        .eq("day_number", n)
        .maybeSingle();
      if (reloadError) throw reloadError;
      if (!savedDay?.topic) {
        throw new HttpError(409);
      }
      topic = savedDay.topic as Topic;
    }

    const previousDay = days.find((d) => d.day_number === n - 1);

    const chosen = topic;
    const [{ lesson, resources }, named] = await Promise.all([
      makeLesson(userId, lang.name, chosen, profile, nextStep(previousDay?.feedback)),
      isOld
        ? renameTopic(userId, lang.name, chosen).catch((error) => {
            // An old title is better than no lesson.
            console.error(error);
            return chosen;
          })
        : chosen,
    ]);

    const save = admin
      .from("days")
      .update({ topic: named, lesson: { ...lesson, language: lang.code }, resources })
      .eq("user_id", userId)
      .eq("day_number", n);
    // With two tabs at once the first lesson counts.
    const { error: lessonError } = await (oldLanguage
      ? save.eq("lesson->>language", oldLanguage)
      : save.is("lesson", null));
    if (lessonError) throw lessonError;

    return { ok: true };
  });
}
