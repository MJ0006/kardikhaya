import { isAccepted } from "@/lib/days";
import { HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import { nextPiece, piecesOf } from "@/lib/make-long-video";
import { makePosts, makeVideo, TooLittle, Unfinished } from "@/lib/make-content";
import type { Posts, Source, Video } from "@/lib/prompts/content";
import type { Feedback } from "@/lib/prompts/feedback";
import type { LongVideo } from "@/lib/prompts/long-video";
import type { Topic } from "@/lib/prompts/ideas";
import type { Lesson } from "@/lib/prompts/lesson";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = /^[1-9]\d{0,5}$/.test(rawN) ? Number(rawN) : null;
    const body: unknown = await request.json().catch(() => null);
    if (
      n === null ||
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      throw new HttpError(400);
    }
    const record = body as Record<string, unknown>;
    const keys = Object.keys(record);
    const kind = record.kind;
    if (keys.length !== 1 || (kind !== "posts" && kind !== "video" && kind !== "long_video")) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const [{ data: profile, error: profileError }, { data: day, error: dayError }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("language, first_name:profile->>first_name, one_line:map->>one_line")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("days")
          .select("topic, lesson, feedback, evidence, submission, own_task, recorded, posts, video, long_video")
          .eq("user_id", userId)
          .eq("day_number", n)
          .maybeSingle(),
      ]);
    if (profileError) throw profileError;
    if (dayError) throw dayError;
    if (!profile || !day?.lesson || !isAccepted(day)) {
      throw new HttpError(409);
    }
    if (kind !== "long_video" && day[kind] != null) {
      return { done: true };
    }
    const work = (day.evidence ?? day.submission) as string | null;
    if (work === null) {
      throw new HttpError(409);
    }

    const topic = day.topic as Topic;
    const lesson = day.lesson as Lesson;
    const feedback = day.feedback as Feedback;
    const code = lesson.language ?? profile.language;
    const lang = languages.find((l) => l.code === code);
    if (!lang) {
      throw new Error(`Unknown language code: ${code}`);
    }

    const source: Source = {
      languageName: lang.name,
      topic,
      lesson,
      work,
      task: (day.own_task as string | null) ?? lesson.task,
      done: feedback.applied === "yes",
      oneLine: (profile.one_line as string | null) ?? "",
      firstName: (profile.first_name as string | null) ?? "",
      recorded: (day.recorded as string | null) ?? null,
    };

    const before = day.long_video as LongVideo | null;
    const total = piecesOf(source);
    if (kind === "long_video" && before && before.made >= total) {
      return { made: before.made, total, done: true };
    }

    let made: Posts | Video | LongVideo;
    try {
      made =
        kind === "posts"
          ? await makePosts(userId, source)
          : kind === "video"
            ? await makeVideo(userId, source)
            : await nextPiece(userId, source, feedback, before);
    } catch (error) {
      if (error instanceof TooLittle) {
        return { too_little: true };
      }
      if (error instanceof Unfinished) {
        return { unfinished: true };
      }
      throw error;
    }

    const save = createAdminClient()
      .from("days")
      .update({ [kind]: made })
      .eq("user_id", userId)
      .eq("day_number", n);
    // Another device may have written the same piece in the meantime. The first one stays.
    const { error: saveError } = await (kind === "long_video" && before
      ? save.eq("long_video->>made", before.made)
      : save.is(kind, null));
    if (saveError) throw saveError;

    // A long video is written piece by piece, so that nothing is lost when the page is closed.
    if ("made" in made) {
      return { made: made.made, total, done: made.made >= total };
    }
    return { done: true };
  });
}
