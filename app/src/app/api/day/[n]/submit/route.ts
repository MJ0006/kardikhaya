import { after } from "next/server";
import { judgeFairly, readWork, toldBefore, writeFeedback } from "@/lib/check-work";
import { isAccepted } from "@/lib/days";
import { isPhoto, MAX_DOCUMENTS, MAX_PHOTOS, type SentFile } from "@/lib/file-types";
import { clean, HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import { nextDay } from "@/lib/next-day";
import type { Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import type { Lesson } from "@/lib/prompts/lesson";
import type { Profile } from "@/lib/prompts/profile";
import { markDays } from "@/lib/steps";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_WORK = 100_000;
const MAX_FIELD = 500;
const MAX_NAME = 200;

// A missing, empty or blank field is null.
function readText(value: unknown, most: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new HttpError(400);
  const text = clean(value);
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

// Only files that were uploaded for this day. What was read in one of them before is kept.
function readFiles(value: unknown, folder: string, before: SentFile[]): SentFile[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new HttpError(400);
  const files = value.map((item: unknown): SentFile => {
    const { path, name } = (item ?? {}) as Record<string, unknown>;
    if (
      typeof path !== "string" ||
      !path.startsWith(folder) ||
      !/^[0-9a-f-]{36}\.(jpg|png|pdf|docx)$/.test(path.slice(folder.length))
    ) {
      throw new HttpError(400);
    }
    const text = before.find((file) => file.path === path)?.text;
    return { path, name: readText(name, MAX_NAME) ?? "file", ...(text && { text }) };
  });
  const photos = files.filter((file) => isPhoto(file.path)).length;
  if (
    photos > MAX_PHOTOS ||
    files.length - photos > MAX_DOCUMENTS ||
    new Set(files.map((file) => file.path)).size < files.length
  ) {
    throw new HttpError(400);
  }
  return files;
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
    const hasFiles = Array.isArray(record.files) && record.files.length > 0;
    if (work.submission === null && work.link === null && !hasFiles) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const [{ data: profile, error: profileError }, { data: day, error: dayError }] =
      await Promise.all([
        supabase.from("profiles").select("language, facts:profile->facts").eq("user_id", userId).maybeSingle(),
        supabase
          .from("days")
          .select("topic, lesson, feedback, files")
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

    const files = readFiles(record.files, `${userId}/${n}/`, (day.files ?? []) as SentFile[]);

    // Saved before any paid call.
    const sent = new Date().toISOString();
    const waiting: Feedback = { sent, applied: "waiting" };
    const admin = createAdminClient();
    const save = admin
      .from("days")
      .update({ ...work, files, evidence: null, feedback: waiting })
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

    const read = await readWork(
      userId,
      lang.name,
      work.own_task ?? lesson.task,
      { ...work, files },
    );
    const { evidence } = read;
    // Kept at once, so that a second try does not read and pay the files again. Only for the work it was read from.
    const { error: evidenceError } = await admin
      .from("days")
      .update({ evidence, files: read.files })
      .eq("user_id", userId)
      .eq("day_number", n)
      .eq("feedback->>sent", sent);
    if (evidenceError) throw evidenceError;

    let feedback: Feedback = { sent, applied: "no" };
    let ownTask = work.own_task;
    if (evidence !== null) {
      const before = day.feedback as Feedback | null;
      const asked = (before?.applied === "no" && before.fix) || null;
      const fair = await judgeFairly(userId, topic, lesson, work.own_task, evidence, asked);
      const { judged } = fair;
      ({ ownTask } = fair);
      const accepted = judged.applied === "yes" || judged.applied === "partly";
      const facts = (profile.facts ?? []) as NonNullable<Profile["facts"]>;
      const told = accepted
        ? await toldBefore(userId, lang.name, topic, facts, evidence).catch((error) => {
            // Without the comparison, the feedback is still feedback.
            console.error(error);
            return [];
          })
        : [];
      feedback = {
        sent,
        applied: judged.applied === "off topic" ? "no" : judged.applied,
        ...(await writeFeedback(
          userId,
          lang.name,
          topic,
          lesson,
          ownTask,
          evidence,
          judged,
          asked,
          told,
        )),
      };
    }
    if (read.unread) feedback.unread = true;
    if (read.unread_file) feedback.unread_file = true;

    // Only for the work it was written for.
    const { error: feedbackError } = await admin
      .from("days")
      // The posts and the marks on the plan read the task too.
      .update({ feedback, own_task: ownTask })
      .eq("user_id", userId)
      .eq("day_number", n)
      .eq("feedback->>sent", sent);
    if (feedbackError) throw feedbackError;
    // Without the marks, the feedback is still feedback. The next ideas try it again.
    if (isAccepted({ feedback })) {
      await markDays(userId).catch(console.error);
      // Ideas take about 6 seconds. While they read the feedback, the next day gets ready.
      after(() => nextDay(userId).catch(console.error));
    }

    return { applied: feedback.applied };
  });
}
