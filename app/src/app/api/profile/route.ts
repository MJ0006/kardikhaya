import { HttpError, handle } from "@/lib/http";
import { basicsDone, type Answer } from "@/lib/interview";
import { languages } from "@/lib/languages";
import {
  mapMessages,
  mapSchema,
  ownPhrases,
  profileMessages,
  profileSchema,
  type BrandMap,
  type Profile,
} from "@/lib/prompts/profile";
import { askJson } from "@/lib/sarvam";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_EDIT = 500;
const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth, follows";

export async function POST() {
  return handle(async (userId) => {
    const supabase = await createClient();
    const { data: row, error: profileError } = await supabase
      .from("profiles")
      .select("language, profile, built_from, skill_edit, goal_edit")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!row) {
      throw new HttpError(409);
    }

    const { data: answerRows, error: answersError } = await supabase
      .from("answers")
      .select(ANSWER_COLUMNS)
      .eq("user_id", userId)
      .not("answer", "is", null)
      .order("n", { ascending: true });
    if (answersError) throw answersError;

    const answers = (answerRows ?? []) as Answer[];
    if (!basicsDone(answers)) {
      throw new HttpError(409);
    }

    const used = answers.length;
    if (row.profile !== null && row.built_from >= used) {
      return { ok: true };
    }

    const lang = languages.find((l) => l.code === row.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${row.language}`);
    }

    const profile = await askJson<Profile>(
      userId,
      "profile",
      profileSchema,
      profileMessages(lang.name, answers),
    );
    profile.phrases = ownPhrases(profile.phrases, answers);

    const skillEdit = (row.skill_edit ?? null) as string | null;
    const goalEdit = (row.goal_edit ?? null) as string | null;
    const forMap: Profile = {
      ...profile,
      skill_focus: skillEdit ?? profile.skill_focus,
      goal: goalEdit ?? profile.goal,
    };
    const map = await askJson<BrandMap>(
      userId,
      "map",
      mapSchema,
      mapMessages(lang.name, forMap, answers),
    );

    const admin = createAdminClient();
    const { error: updateError } = await admin
      .from("profiles")
      .update({ profile, map, built_from: used })
      .eq("user_id", userId)
      // Whoever changed the language in the meantime gets a new profile in that language.
      .eq("language", row.language)
      .lt("built_from", used);
    if (updateError) throw updateError;

    return { ok: true };
  });
}

export async function PATCH(request: Request) {
  return handle(async (userId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new HttpError(400);
    }

    const record = body as Record<string, unknown>;
    const hasSkill = Object.hasOwn(record, "skill");
    const hasGoal = Object.hasOwn(record, "goal");
    if (!hasSkill && !hasGoal) {
      throw new HttpError(400);
    }

    const changes: { skill_edit?: string | null; goal_edit?: string | null } = {};
    if (hasSkill) {
      if (typeof record.skill !== "string") {
        throw new HttpError(400);
      }
      const trimmed = record.skill.trim();
      if (trimmed.length > MAX_EDIT) {
        throw new HttpError(400);
      }
      changes.skill_edit = trimmed === "" ? null : trimmed;
    }
    if (hasGoal) {
      if (typeof record.goal !== "string") {
        throw new HttpError(400);
      }
      const trimmed = record.goal.trim();
      if (trimmed.length > MAX_EDIT) {
        throw new HttpError(400);
      }
      changes.goal_edit = trimmed === "" ? null : trimmed;
    }

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("profiles")
      .update(changes)
      .eq("user_id", userId)
      .not("profile", "is", null)
      .select("user_id");
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new HttpError(409);
    }

    return { ok: true };
  });
}
