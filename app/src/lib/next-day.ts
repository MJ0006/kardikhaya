import { isAccepted } from "./days";
import { HttpError } from "./http";
import { languages } from "./languages";
import { makeIdeas } from "./make-day";
import type { Feedback } from "./prompts/feedback";
import { withEdits, type BrandMap, type Profile } from "./prompts/profile";
import { markDays } from "./steps";
import { createAdminClient } from "./supabase/admin";

const running = new Map<string, Promise<number>>();

// Gives the number of the open day. When the last one is accepted, it makes the next with three ideas.
// Two taps, two devices, and the start right after accepted work share one run, so that it is paid once.
export function nextDay(userId: string): Promise<number> {
  const known = running.get(userId);
  if (known) return known;
  const run = makeNextDay(userId).finally(() => running.delete(userId));
  running.set(userId, run);
  return run;
}

async function makeNextDay(userId: string): Promise<number> {
  const admin = createAdminClient();
  const { data: row, error: profileError } = await admin
    .from("profiles")
    .select("language, profile, map, built_from, skill_edit, goal_edit")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!row || !row.profile || !row.map) {
    throw new HttpError(409);
  }

  const { data: dayRows, error: daysError } = await admin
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
    return last.day_number;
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
  const { data: now, error: nowError } = await admin
    .from("profiles")
    .select("language")
    .eq("user_id", userId)
    .maybeSingle();
  if (nowError) throw nowError;
  if (now?.language !== row.language) {
    throw new HttpError(409);
  }

  const n = last ? last.day_number + 1 : 1;
  const { error: upsertError } = await admin
    .from("days")
    .upsert(
      { user_id: userId, day_number: n, ideas },
      { onConflict: "user_id,day_number", ignoreDuplicates: true },
    );
  if (upsertError) throw upsertError;

  return n;
}
