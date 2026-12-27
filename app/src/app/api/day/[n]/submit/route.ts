import { judgeWork, readWork, writeFeedback } from "@/lib/check-work";
import { isAccepted } from "@/lib/days";
import { HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import type { Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import type { Lesson } from "@/lib/prompts/lesson";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_WORK = 100_000;
const MAX_FIELD = 500;

// A missing, empty or blank field is null.
function readText(value: unknown, most: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new HttpError(400);
  const text = value.trim();
  if (text.length > most) throw new HttpError(400);
  return text === "" ? null : text;
}

function readLink(value: unknown): string | null {
  const link = readText(value, MAX_FIELD);
  if (link === null) return null;
  const url = URL.parse(link);
  if (!url || !["http:", "https:"].includes(url.protocol)) throw new HttpError(400);
  return url.href;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = /^[1-9]\d{0,5}$/.test(rawN) ? Number(rawN) : null;
    const body: unknown = await request.json().catch(() => null);
    if (n === null || typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new HttpError(400);
    }
    const record = body as Record<string, unknown>;
    const work = {
      submission: readText(record.text, MAX_WORK),
      link: readLink(record.link),
      own_task: readText(record.own_task, MAX_FIELD),
      recorded: readText(record.recorded, MAX_FIELD),
    };
    // The work that the page knows. Without it, a second device could replace work without a word.
    const seen = readText(record.seen, MAX_FIELD);
    if (work.submission === null && work.link === null) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const [{ data: profile, error: profileError }, { data: day, error: dayError }] =
      await Promise.all([
        supabase.from("profiles").select("language").eq("user_id", userId).maybeSingle(),
        supabase
          .from("days")
          .select("topic, lesson, feedback")
          .eq("user_id", userId)
          .eq("day_number", n)
          .maybeSingle(),
      ]);
    if (profileError) throw profileError;
    if (dayError) throw dayError;
    if (!profile || !day?.lesson || isAccepted(day)) {
      throw new HttpError(409);
    }
    const topic = day.topic as Topic;
    const lesson = day.lesson as Lesson;
    // The feedback speaks the language of its lesson. After a change of language, 12 of 26 were a mix of both.
    const code = lesson.language ?? profile.language;
    const lang = languages.find((l) => l.code === code);
    if (!lang) {
      throw new Error(`Unknown language code: ${code}`);
    }

    // Saved before any paid call.
    const sent = new Date().toISOString();
    const waiting: Feedback = { sent, applied: "waiting" };
    const admin = createAdminClient();
    const save = admin
      .from("days")
      .update({ ...work, evidence: null, feedback: waiting })
      .eq("user_id", userId)
      .eq("day_number", n);
    const { data: saved, error: saveError } = await (
      seen === null
        ? save.is("feedback", null)
        : save.eq("feedback->>sent", seen).in("feedback->>applied", ["waiting", "no"])
    ).select("day_number");
    if (saveError) throw saveError;
    if (saved.length === 0) {
      throw new HttpError(409);
    }

    const { evidence, unread } = await readWork(
      userId,
      lang.name,
      work.own_task ?? lesson.task,
      work,
    );
    let feedback: Feedback = { sent, applied: "no" };
    if (evidence !== null) {
      const judged = await judgeWork(userId, topic, lesson, work.own_task, evidence);
      feedback = {
        sent,
        applied: judged.applied === "off topic" ? "no" : judged.applied,
        ...(await writeFeedback(
          userId,
          lang.name,
          topic,
          lesson,
          work.own_task,
          evidence,
          judged,
        )),
      };
    }
    if (unread) feedback.unread = true;

    // Only for the work it was written for.
    const { error: feedbackError } = await admin
      .from("days")
      .update({ evidence, feedback })
      .eq("user_id", userId)
      .eq("day_number", n)
      .eq("feedback->>sent", sent);
    if (feedbackError) throw feedbackError;

    return { applied: feedback.applied };
  });
}
