import { HttpError, handle } from "@/lib/http";
import { openQuestion, type Answer } from "@/lib/interview";
import { languages } from "@/lib/languages";
import { speak } from "@/lib/sarvam";
import { createClient } from "@/lib/supabase/server";

const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth, follows";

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
    if (typeof rawN !== "number" || !Number.isInteger(rawN) || rawN < 1) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("language, topics")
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

    const { data: answers, error: answersError } = await supabase
      .from("answers")
      .select(ANSWER_COLUMNS)
      .eq("user_id", userId)
      .order("n", { ascending: true });
    if (answersError) throw answersError;

    const rows = (answers ?? []) as Answer[];
    const stored = rows.find((row) => row.n === rawN);
    let text: string;
    if (stored) {
      text = stored.question;
    } else {
      const topics = (profile.topics ?? null) as string[] | null;
      const open = openQuestion(rows, topics, lang.code);
      if (!open || open === "write" || open.n !== rawN) {
        throw new HttpError(409);
      }
      text = open.question;
    }

    const audio = await speak(userId, text, lang.code);
    return { audio: audio.toString("base64") };
  });
}
