import { TALK_RUPEES, talkAddress } from "@/lib/coach";
import { isAccepted } from "@/lib/days";
import { HttpError, handle } from "@/lib/http";
import { LimitError, creditsLeft, spend } from "@/lib/spend";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

// Sarvam's voice kit asks here for the address of a talk, instead of at Sarvam with the key. The rest of the path is made by the kit, and nothing in it counts.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = /^[1-9]\d{0,5}$/.test(rawN) ? Number(rawN) : null;
    // The kit always sends this. A link on another site cannot, so it cannot use up somebody's credits.
    if (n === null || !request.headers.has("x-api-key")) throw new HttpError(400);

    const supabase = await createClient();
    const { data: day, error } = await supabase
      .from("days")
      .select("lesson, feedback")
      .eq("user_id", userId)
      .eq("day_number", n)
      .maybeSingle();
    if (error) throw error;
    if (!day?.lesson || isAccepted(day)) throw new HttpError(409);

    // Asked before the address, so that nobody waits for one that they cannot use. Two more are for reading their answer after the talk.
    if ((await creditsLeft(userId)) < TALK_RUPEES * 10 + 2) throw new LimitError("user_cap");
    const address = await talkAddress();
    // Paid before the browser can use it.
    await spend(userId, "coach", TALK_RUPEES);
    return address;
  });
}
