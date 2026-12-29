import { SarvamAIError } from "sarvamai";
import { placeCall } from "@/lib/phone";
import { LimitError } from "@/lib/spend";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

// Sarvam holds 4 talks at once, and visitors of the app need some of them. A call also costs about as much as a whole visit.
const MOST_CALLS = 8;
const WAIT_MS = 20_000;
const MOST_MS = 270_000;

// Started by Vercel every evening at about 7 in India: calls everybody who asked for it and has an open day.
export async function GET(request: Request) {
  const { CRON_SECRET } = process.env;
  if (!CRON_SECRET || request.headers.get("authorization") !== `Bearer ${CRON_SECRET}`) {
    return Response.json({ error: "signed_out" }, { status: 401 });
  }
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("user_id")
    .eq("call_daily", true)
    .not("call_consent_at", "is", null)
    .not("phone", "is", null)
    .order("last_call_at", { ascending: true, nullsFirst: true })
    .limit(200);
  if (error) {
    console.error(error);
    return Response.json({ error: "failed" }, { status: 502 });
  }

  const from = Date.now();
  let called = 0;
  for (const { user_id } of data) {
    for (;;) {
      if (called >= MOST_CALLS || Date.now() - from > MOST_MS) return Response.json({ called });
      try {
        if ((await placeCall(user_id)) === "calling") called++;
      } catch (failure) {
        // The money of the whole app or at Sarvam is used up. Everybody else would get the same answer.
        if (failure instanceof LimitError && failure.limit === "app_cap") return Response.json({ called });
        if (failure instanceof SarvamAIError && failure.statusCode === 402) return Response.json({ called });
        if (failure instanceof SarvamAIError && failure.statusCode === 429) {
          await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
          continue;
        }
        if (!(failure instanceof LimitError)) console.error(failure);
      }
      break;
    }
  }
  return Response.json({ called });
}
