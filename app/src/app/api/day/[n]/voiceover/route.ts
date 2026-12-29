import { isAccepted } from "@/lib/days";
import { cutTo } from "@/lib/fit";
import { scriptParts } from "@/lib/hear-lesson";
import { HttpError, handle } from "@/lib/http";
import type { LanguageCode } from "@/lib/languages";
import type { Video } from "@/lib/prompts/content";
import type { LongVideo } from "@/lib/prompts/long-video";
import { MOST_CLONED, speakAs } from "@/lib/sarvam";
import { createClient } from "@/lib/supabase/server";
import { MIN_VOICE_S, MOST_VOICE_S, wavSeconds } from "@/lib/wav";

export const maxDuration = 300;

const MAX_BYTES = 2 * 1024 * 1024;

// Reads a script in the person's own voice. The recording is used for this one call and saved nowhere.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = /^[1-9]\d{0,5}$/.test(rawN) ? Number(rawN) : null;
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const chapter = form?.get("chapter") ?? null;
    if (
      n === null ||
      form?.get("consent") !== "yes" ||
      !(file instanceof File) ||
      file.size > MAX_BYTES ||
      (chapter !== null && !/^\d$/.test(String(chapter)))
    ) {
      throw new HttpError(400);
    }
    // Checked before the price is taken. The page never sends anything else.
    const seconds = wavSeconds(new Uint8Array(await file.arrayBuffer()));
    if (seconds === null || seconds < MIN_VOICE_S || seconds > MOST_VOICE_S) throw new HttpError(400);

    const supabase = await createClient();
    const [{ data: day, error }, { data: profile, error: profileError }] = await Promise.all([
      supabase
        .from("days")
        .select("language:lesson->>language, feedback, video, long_video")
        .eq("user_id", userId)
        .eq("day_number", n)
        .maybeSingle(),
      supabase.from("profiles").select("language").eq("user_id", userId).maybeSingle(),
    ]);
    if (error) throw error;
    if (profileError) throw profileError;
    const script =
      chapter === null
        ? (day?.video as Video | null)
        : (day?.long_video as LongVideo | null)?.chapters[Number(chapter)];
    if (!day || !profile || !isAccepted(day) || !script || script.shots.length === 0) throw new HttpError(409);

    const code = (day.language ?? profile.language) as LanguageCode;
    const text = cutTo(MOST_CLONED, scriptParts(script, code).join("\n"));
    const audio = await speakAs(userId, file, text, code);
    return { audio: audio.toString("base64") };
  });
}
