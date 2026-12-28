import { isAccepted } from "@/lib/days";
import { HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import { makeIdeas } from "@/lib/make-day";
import type { Feedback } from "@/lib/prompts/feedback";
import { withEdits, type BrandMap, type Profile } from "@/lib/prompts/profile";
import { markDays } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

export async function POST() {
  return handle(async (userId) => {
    const supabase = await createClient();
    const { data: row, error: profileError } = await supabase
      .from("profiles")
      .select("language, profile, map, built_from, skill_edit, goal_edit")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!row || !row.profile || !row.map) {
      throw new HttpError(409);
    }

    const { data: dayRows, error: daysError } = await supabase
      .from("days")
      .select("day_number, topic, feedback")
      .eq("user_id", userId)
      .order("day_number", { ascending: true });
    if (daysError) throw daysError;

    const days = (dayRows ?? []) as {
      day_number: number;
      topic: { title: string } | null;
      feedback: Feedback | null;
    }[];
    const last = days.at(-1) ?? null;
    if (last && !isAccepted(last)) {
      return { n: last.day_number };
    }

    // After a change of language the profile has to be written again first. Ideas would come in its old language.
    if (row.built_from === 0) {
      throw new HttpError(409);
    }

    const lang = languages.find((l) => l.code === row.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${row.language}`);
    }

    const pastTopics = days
      .map((day) => day.topic?.title)
      .filter((title): title is string => typeof title === "string" && title.length > 0);

    const [ideas] = await Promise.all([
      makeIdeas(
        userId,
        lang.name,
        withEdits(row.profile as Profile, row),
        row.map as BrandMap,
        pastTopics,
        last?.feedback?.next_focus ?? null,
      ),
      // Work from before there were marks, or whose comparison failed.
      markDays(userId).catch(console.error),
    ]);

    // Whoever changed the language in the meantime would get ideas in the old one.
    const { data: now, error: nowError } = await supabase
      .from("profiles")
      .select("language")
      .eq("user_id", userId)
      .maybeSingle();
    if (nowError) throw nowError;
    if (now?.language !== row.language) {
      throw new HttpError(409);
    }

    const n = last ? last.day_number + 1 : 1;
    const admin = createAdminClient();
    const { error: upsertError } = await admin
      .from("days")
      .upsert(
        { user_id: userId, day_number: n, ideas },
        { onConflict: "user_id,day_number", ignoreDuplicates: true },
      );
    if (upsertError) throw upsertError;

    return { n };
  });
}
