import { HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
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

    const language =
      typeof body === "object" && body !== null && "language" in body
        ? (body as { language: unknown }).language
        : undefined;

    if (typeof language !== "string" || !languageCodes.has(language)) {
      throw new HttpError(400);
    }

    const admin = createAdminClient();
    const { data: before, error: beforeError } = await admin
      .from("profiles")
      .select("language")
      .eq("user_id", userId)
      .maybeSingle();
    if (beforeError) throw beforeError;

    const { error } = await admin
      .from("profiles")
      .upsert(
        // Reset built_from so the profile is written again in the new language.
        { user_id: userId, language, built_from: 0 },
        { onConflict: "user_id" },
      );
    if (error) throw error;

    if (before && before.language !== language) {
      // Questions that wait for an answer are in the old language. The interview writes them again.
      const { error: waitingError } = await admin
        .from("answers")
        .delete()
        .eq("user_id", userId)
        .is("answer", null)
        .eq("skipped", false);
      if (waitingError) throw waitingError;

      // So are ideas that nobody has chosen from yet. A lesson stays: they may be working on its task.
      const { error: ideasError } = await admin
        .from("days")
        .delete()
        .eq("user_id", userId)
        .is("topic", null);
      if (ideasError) throw ideasError;
    }

    return { ok: true };
  });
}
