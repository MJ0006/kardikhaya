import { HttpError, handle } from "@/lib/http";
import { hasPhoneCoach, indianNumber, isStopped, stopMark } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

// Saves the number for calls of the coach, or takes it out again: { phone, consent: true, daily } or { phone: null }.
export async function POST(request: Request) {
  return handle(async (userId) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const admin = createAdminClient();
    const { data: profile, error } = await admin.from("profiles").select("phone").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    if (!profile) throw new HttpError(409);
    const before = profile.phone as string | null;

    if (body?.phone === null) {
      // The mark of a stopped number stays, or the same number could be typed in again.
      if (before === null || isStopped(before)) return { phone: null };
      const { error: goneError } = await admin
        .from("profiles")
        .update({ phone: null, call_consent_at: null, call_daily: false })
        .eq("user_id", userId)
        .eq("phone", before);
      if (goneError) throw goneError;
      return { phone: null };
    }

    if (!hasPhoneCoach()) throw new HttpError(409);
    const phone = typeof body?.phone === "string" ? indianNumber(body.phone) : null;
    if (phone === null) return { problem: "number" };
    if (body?.consent !== true || typeof body.daily !== "boolean") throw new HttpError(400);
    if (isStopped(before)) return { problem: "stopped" };
    const { data: stopped, error: stoppedError } = await admin
      .from("profiles")
      .select("user_id")
      .eq("phone", stopMark(phone))
      .limit(1);
    if (stoppedError) throw stoppedError;
    if (stopped.length > 0) return { problem: "stopped" };

    const save = admin
      .from("profiles")
      .update({ phone, call_consent_at: new Date().toISOString(), call_daily: body.daily })
      .eq("user_id", userId);
    // "Stop" can be said in this very moment.
    const { data: saved, error: saveError } = await (before === null ? save.is("phone", null) : save.eq("phone", before)).select("user_id");
    // Another account has this number.
    if (saveError?.code === "23505") return { problem: "taken" };
    if (saveError) throw saveError;
    if (saved.length === 0) throw new HttpError(409);
    return { phone };
  });
}
