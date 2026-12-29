import { after } from "next/server";
import { type Checkin, talkLines, type TalkLine, whatTheyLearned } from "@/lib/coach";
import { giveCallBack, isOurNote, stopMark, wantsNoCalls } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

type Result = {
  status?: string;
  interaction_id?: string | null;
  webhook_config?: { metadata?: unknown } | null;
  interaction_transcript?: { role?: string; en_text?: string }[] | null;
};

// Sarvam tells here how a call went. It has no sign-in, so only a result with our own signature counts.
export async function POST(request: Request) {
  const result = (await request.json().catch(() => null)) as Result | null;
  const note = result?.webhook_config?.metadata;
  if (!result || !isOurNote(note)) return Response.json({ error: "signed_out" }, { status: 401 });
  const { user, day, to } = note;
  const talk = result.interaction_id;

  after(async () => {
    if (result.status !== "connected" || !talk) return giveCallBack(user);
    const lines = await talkLines(talk).catch((error): TalkLine[] => {
      console.error(error);
      // Only an English version, but enough to hear a "stop".
      return (result.interaction_transcript ?? []).map(({ role, en_text }) => ({ role: role ?? "", content: en_text ?? "" }));
    });
    const admin = createAdminClient();
    if (await wantsNoCalls(lines)) {
      const { data: profile, error } = await admin.from("profiles").select("phone").eq("user_id", user).maybeSingle();
      if (error) throw error;
      // Only the number that was called, not a new one.
      if (profile?.phone && stopMark(profile.phone) === to) {
        const { error: stopError } = await admin
          .from("profiles")
          .update({ phone: to, call_consent_at: null, call_daily: false })
          .eq("user_id", user)
          .eq("phone", profile.phone);
        if (stopError) throw stopError;
      }
      // Perhaps a stranger. Nothing that they said is kept.
      return;
    }
    const learned = await whatTheyLearned(user, lines);
    if (learned === null) return;
    const checkin: Checkin = { talk, at: new Date().toISOString(), learned };
    const { error: saveError } = await admin.from("days").update({ checkin }).eq("user_id", user).eq("day_number", day);
    if (saveError) throw saveError;
  });
  return Response.json({ ok: true });
}
