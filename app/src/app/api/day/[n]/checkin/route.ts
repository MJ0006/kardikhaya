import { type Checkin, isTalkOf, talkLines, talkerOf, whatTheyLearned } from "@/lib/coach";
import { HttpError, handle } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

// After a talk with the coach: keeps what the person said they learned.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = /^[1-9]\d{0,5}$/.test(rawN) ? Number(rawN) : null;
    const body = (await request.json().catch(() => null)) as { talk?: unknown } | null;
    const talk = body?.talk;
    // Only their own talks, or a guessed number would show the words of somebody else.
    if (n === null || typeof talk !== "string" || !isTalkOf(talk, talkerOf(userId, n))) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: day, error } = await supabase
      .from("days")
      .select("checkin")
      .eq("user_id", userId)
      .eq("day_number", n)
      .maybeSingle();
    if (error) throw error;
    if (!day) throw new HttpError(409);
    const before = day.checkin as Checkin | null;
    if (before?.talk === talk) return { learned: before.learned };

    const learned = await whatTheyLearned(userId, await talkLines(talk));
    // A talk without an answer never takes an older one away.
    if (learned !== null) {
      const checkin: Checkin = { talk, at: new Date().toISOString(), learned };
      const { error: saveError } = await createAdminClient()
        .from("days")
        .update({ checkin })
        .eq("user_id", userId)
        .eq("day_number", n);
      if (saveError) throw saveError;
    }
    return { learned };
  });
}
