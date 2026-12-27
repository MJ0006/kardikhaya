import { hasOldFacts, ideaList, isAccepted } from "@/lib/days";
import { clean, HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import {
  correctTopic,
  isInOldLanguage,
  makeLesson,
  makeOwnTopic,
  renameTopic,
} from "@/lib/make-day";
import { nextStep, type Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import { withEdits, type BrandMap, type Profile } from "@/lib/prompts/profile";
import { bringLessonBack, withLesson, type LessonDay } from "@/lib/saved";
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
      .select("day_number, ideas, topic, lesson, resources, feedback, versions")
      .eq("user_id", userId)
      .order("day_number", { ascending: true });
    if (daysError) throw daysError;

    const days = (dayRows ?? []) as (LessonDay & {
      ideas: Topic[] | null;
      feedback: Feedback | null;
    })[];
    const day = days.find((d) => d.day_number === n);
    if (!day) {
      throw new HttpError(409);
    }

    const lang = languages.find((l) => l.code === row.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${row.language}`);
    }

    const profile = withEdits(row.profile as Profile, row);
    const map = row.map as BrandMap;
    const { removed } = row.profile as Profile;

    const old = day.lesson;
    const oldFacts = old !== null && hasOldFacts(old, removed);
    // An accepted day stays as it was, also after a change of language or a corrected fact.
    if (old !== null && (isAccepted(day) || (old.language === lang.code && !oldFacts))) {
      return { ok: true };
    }

    // Written in this language before.
    const kept = day.versions?.[lang.code];
    if (old !== null && kept && !hasOldFacts(kept.lesson, removed)) {
      await bringLessonBack(userId, day, kept);
      return { ok: true };
    }

    const admin = createAdminClient();

    let topic = day.topic;
    let isOld = old !== null && old.language !== lang.code && (!oldFacts || day.topic?.own === true);
    if (!topic) {
      const match = ideaList(days).find((idea) => clean(idea.title) === title);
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
    } else if (oldFacts) {
      topic = await correctTopic(userId, lang.name, profile, map, topic);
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
      .update({
        topic: named,
        lesson: { ...lesson, language: lang.code, removed: removed?.length ?? 0 },
        resources,
        versions: oldFacts ? null : withLesson(day),
      })
      .eq("user_id", userId)
      .eq("day_number", n);
    // With two tabs at once the first lesson counts.
    const { error: lessonError } = await (old?.language
      ? save
          .eq("lesson->>language", old.language)
          .filter("lesson->>removed", old.removed === undefined ? "is" : "eq", old.removed ?? null)
      : save.is("lesson", null));
    if (lessonError) throw lessonError;

    return { ok: true };
  });
}
