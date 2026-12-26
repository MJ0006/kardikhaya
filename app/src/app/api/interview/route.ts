import { HttpError, handle } from "@/lib/http";
import { openQuestion, type Answer } from "@/lib/interview";
import { languages } from "@/lib/languages";
import { LONG_ANSWER, condense } from "@/lib/notes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_ANSWER = 100_000;
const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth";

export async function POST(request: Request) {
  return handle(async (userId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }

    const rawN =
      typeof body === "object" && body !== null && "n" in body
        ? (body as { n: unknown }).n
        : undefined;
    const rawAnswer =
      typeof body === "object" && body !== null && "answer" in body
        ? (body as { answer: unknown }).answer
        : undefined;

    if (
      typeof rawN !== "number" ||
      !Number.isInteger(rawN) ||
      rawN < 1 ||
      typeof rawAnswer !== "string"
    ) {
      throw new HttpError(400);
    }

    const answer = rawAnswer.trim();
    if (answer.length === 0 || answer.length > MAX_ANSWER) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("language")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) {
      throw new HttpError(409);
    }

    const lang = languages.find((l) => l.code === profile.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${profile.language}`);
    }

    async function loadRows(): Promise<Answer[]> {
      const { data, error } = await supabase
        .from("answers")
        .select(ANSWER_COLUMNS)
        .eq("user_id", userId)
        .order("n", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Answer[];
    }

    let rows = await loadRows();
    let existing = rows.find((row) => row.n === rawN);

    if (!existing) {
      const open = openQuestion(rows, lang.code);
      if (!open || open.n !== rawN) {
        throw new HttpError(409);
      }
      const admin = createAdminClient();
      const { error: insertError } = await admin.from("answers").upsert(
        {
          user_id: userId,
          n: open.n,
          round: open.round,
          question: open.question,
          answer,
        },
        { onConflict: "user_id,n", ignoreDuplicates: true },
      );
      if (insertError) throw insertError;
      rows = await loadRows();
      existing = rows.find((row) => row.n === rawN);
    }

    if (!existing || existing.answer !== answer) {
      throw new HttpError(409);
    }

    const toCondense = rows.filter(
      (row) =>
        row.answer !== null &&
        row.answer.length > LONG_ANSWER &&
        row.notes === null,
    );
    if (toCondense.length > 0) {
      const admin = createAdminClient();
      for (const row of toCondense) {
        try {
          const notes = await condense(
            userId,
            row.answer!,
            row.question,
            lang.name,
          );
          if (notes !== null) {
            const { error: updateError } = await admin
              .from("answers")
              .update({ notes })
              .eq("user_id", userId)
              .eq("n", row.n)
              .is("notes", null);
            if (updateError) throw updateError;
          }
        } catch (err) {
          console.error(err);
        }
      }
    }

    return openQuestion(rows, lang.code) ?? { done: true };
  });
}
