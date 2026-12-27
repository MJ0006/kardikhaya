import { withoutFacts } from "@/lib/days";
import { HttpError, handle } from "@/lib/http";
import type { Answer } from "@/lib/interview";
import { languages } from "@/lib/languages";
import { correctProfile, takeOut } from "@/lib/make-profile";
import type { Topic } from "@/lib/prompts/ideas";
import {
  mapMessages,
  mapSchema,
  withEdits,
  type BrandMap,
  type Profile,
} from "@/lib/prompts/profile";
import { askJson } from "@/lib/sarvam";
import { factsFromSentences, type SavedProfile, type Versions } from "@/lib/saved";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

// Takes out facts that are not right, for good, and draws the map again without them.
export async function POST(request: Request) {
  return handle(async (userId) => {
    const body = (await request.json().catch(() => null)) as { wrong?: unknown } | null;
    const wrong = body?.wrong;
    if (
      !Array.isArray(wrong) ||
      wrong.length === 0 ||
      !wrong.every((fact): fact is string => typeof fact === "string")
    ) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: row, error: profileError } = await supabase
      .from("profiles")
      .select("language, profile, built_from, skill_edit, goal_edit, versions")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw profileError;
    const profile = (row?.profile ?? null) as Profile | null;
    const facts = profile?.facts ?? [];

    const { data: answerRows, error: answersError } = await supabase
      .from("answers")
      .select("n, round, topic, level, question, answer, notes, skipped, depth, follows")
      .eq("user_id", userId)
      .not("answer", "is", null)
      .order("n", { ascending: true });
    if (answersError) throw answersError;
    const answers = (answerRows ?? []) as Answer[];

    // A profile that is just being made again would bring the facts back.
    if (
      !row ||
      !profile?.made ||
      row.built_from !== answers.length ||
      !wrong.every((fact) => facts.includes(fact))
    ) {
      throw new HttpError(409);
    }
    // Without any fact there is no profile. A fact takes the others from its sentence with it.
    if (takeOut(profile, answers, wrong).told.facts.length === 0) {
      throw new HttpError(400);
    }

    const lang = languages.find((l) => l.code === row.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${row.language}`);
    }

    const right = await correctProfile(userId, lang.name, profile, answers, wrong);
    const map = await askJson<BrandMap>(
      userId,
      "map",
      mapSchema,
      mapMessages(lang.name, withEdits(right, row)),
    );

    // What was written in the other languages still has the fact, so it is not used any more.
    const others = row.versions as Versions<SavedProfile>;
    const versions =
      others &&
      Object.fromEntries(
        Object.entries(others).map(([code, other]) => [code, { ...other, built_from: 0, ideas: null }]),
      );
    const wrongAnywhere = [...wrong, ...factsFromSentences(others, right.removed ?? [])];

    const admin = createAdminClient();
    const { data: saved, error: saveError } = await admin
      .from("profiles")
      .update({ profile: right, map, versions })
      .eq("user_id", userId)
      .eq("language", row.language)
      .eq("built_from", row.built_from)
      // With two devices at once, the second one would bring back what the first one took out.
      .eq("profile->>made", profile.made)
      .select("user_id");
    if (saveError) throw saveError;
    if (saved.length === 0) {
      throw new HttpError(409);
    }

    // Ideas that nobody has chosen from yet are made again.
    const { error: ideasError } = await admin
      .from("days")
      .delete()
      .eq("user_id", userId)
      .is("topic", null);
    if (ideasError) throw ideasError;

    const { data: days, error: daysError } = await admin
      .from("days")
      .select("day_number, ideas, topic")
      .eq("user_id", userId);
    if (daysError) throw daysError;
    for (const day of days as { day_number: number; ideas: Topic[] | null; topic: Topic }[]) {
      const { error } = await admin
        .from("days")
        .update({ ...withoutFacts(day, wrongAnywhere), versions: null })
        .eq("user_id", userId)
        .eq("day_number", day.day_number);
      if (error) throw error;
    }

    return { ok: true };
  });
}
