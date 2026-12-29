import { lessonParts, scriptParts } from "@/lib/hear-lesson";
import { HttpError, handle } from "@/lib/http";
import { openQuestion, type Answer } from "@/lib/interview";
import { languages, type LanguageCode } from "@/lib/languages";
import type { Video } from "@/lib/prompts/content";
import type { Lesson } from "@/lib/prompts/lesson";
import { speak } from "@/lib/sarvam";
import { createClient } from "@/lib/supabase/server";

const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth, follows";

// One part of the lesson or of the video script, and how many there are, so that the page can ask for the next one.
async function speakDay(userId: string, day: unknown, part: unknown, script: boolean) {
  if (!/^[1-9]\d{0,5}$/.test(String(day)) || !Number.isSafeInteger(part)) {
    throw new HttpError(400);
  }
  const supabase = await createClient();
  const [{ data: row, error }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from("days").select("lesson, video").eq("user_id", userId).eq("day_number", day).maybeSingle(),
    supabase.from("profiles").select("language").eq("user_id", userId).maybeSingle(),
  ]);
  if (error) throw error;
  if (profileError) throw profileError;
  const lesson = row?.lesson as Lesson | null | undefined;
  const video = row?.video as Video | null | undefined;
  if (!lesson || (script && !video)) {
    throw new HttpError(409);
  }
  // The script is written in the language of its lesson.
  const code = lesson.language ?? (profile?.language as LanguageCode);
  const parts = script && video ? scriptParts(video, code) : lessonParts(lesson, code);
  const text = parts[part as number];
  if (text === undefined) {
    throw new HttpError(400);
  }
  const audio = await speak(
    userId,
    text,
    code,
    process.env.EXPRESSIVE_TTS_MODEL,
  );
  return { audio: audio.toString("base64"), parts: parts.length };
}

export async function POST(request: Request) {
  return handle(async (userId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }

    if (typeof body === "object" && body !== null && "day" in body) {
      const { day, part, script } = body as { day: unknown; part?: unknown; script?: unknown };
      return speakDay(userId, day, part, script === true);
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
