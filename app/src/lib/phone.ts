import { createHmac, timingSafeEqual } from "node:crypto";
import { SarvamAIError } from "sarvamai";
import { coachFacts, hasCoach, TALK_RUPEES, type TalkLine } from "./coach";
import { isAccepted } from "./days";
import { languages, type LanguageCode } from "./languages";
import { callHello } from "./prompts/call-hello";
import type { Feedback } from "./prompts/feedback";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import { judge } from "./sarvam";
import { creditsLeft, giveBack, LimitError, spend } from "./spend";
import { createAdminClient } from "./supabase/admin";

// The talk, and 0.20 rupees for each 30 seconds of the line.
const CALL_RUPEES = TALK_RUPEES + 1.2;
const KIND = "phone";
const CALLS = "https://apps.sarvam.ai/api/outbounds/v1";
const ONE_DAY_MS = 20 * 60 * 60 * 1000;
const STOPPED = "stopped:";

// Vercel sets the last one. Without it Sarvam could not tell us how a call went, and nobody could stop the calls.
const NEEDED = ["COACH_VERSION", "COACH_CONNECTION", "COACH_NUMBER", "COACH_SECRET", "VERCEL_PROJECT_PRODUCTION_URL"];

export const hasPhoneCoach = () => hasCoach() && NEEDED.every((name) => process.env[name]);

const sign = (text: string) => createHmac("sha256", process.env.COACH_SECRET ?? "").update(text).digest("hex");

// Whoever says "stop" loses the number here. Only this mark stays, so that no other account can bring the number back.
export const stopMark = (phone: string) => `${STOPPED}${sign(phone)}`;
export const isStopped = (phone: string | null) => phone?.startsWith(STOPPED) ?? false;

// What the pages may know about it.
export const phoneOf = (row: { phone: string | null; call_daily: boolean }) => ({
  number: isStopped(row.phone) ? null : row.phone,
  stopped: isStopped(row.phone),
  daily: row.call_daily,
});

// A mobile number in India, written in any usual way. null for everything else.
export function indianNumber(text: string): string | null {
  const digits = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(text.slice(0, 40).replace(/[\s().-]/g, ""))?.[1];
  return digits ? `+91${digits}` : null;
}

// Nobody is called at night, also not when somebody else typed their number.
export function isDaytime(now = new Date()): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  return hour >= 9 && hour < 21;
}

// What Sarvam sends back with the result of a call. With the signature nobody else can write a result.
export type CallNote = { user: string; day: number; to: string; sign: string };
const noteText = ({ user, day, to }: Omit<CallNote, "sign">) => `${user} ${day} ${to}`;
export const noteFor = (user: string, day: number, phone: string): CallNote => {
  const note = { user, day, to: stopMark(phone) };
  return { ...note, sign: sign(noteText(note)) };
};
export function isOurNote(note: unknown): note is CallNote {
  if (typeof note !== "object" || note === null || !process.env.COACH_SECRET) return false;
  const { user, day, to, sign: given } = note as Record<string, unknown>;
  if (typeof user !== "string" || typeof day !== "number" || typeof to !== "string" || typeof given !== "string") return false;
  const right = Buffer.from(sign(noteText({ user, day, to })));
  const theirs = Buffer.from(given);
  return right.length === theirs.length && timingSafeEqual(right, theirs);
}

export type CallReply = "calling" | "today" | "night" | "no_task" | "no_number";

// Calls the person about their open day. One call a day in all, whoever asked for it: the button, the evening, or two devices at once.
export async function placeCall(userId: string): Promise<CallReply> {
  if (!hasPhoneCoach()) return "no_number";
  if (!isDaytime()) return "night";
  const admin = createAdminClient();
  const [{ data: profile, error }, { data: day, error: dayError }] = await Promise.all([
    admin.from("profiles").select("language, phone, call_consent_at, last_call_at").eq("user_id", userId).maybeSingle(),
    admin
      .from("days")
      .select("day_number, topic, lesson, feedback")
      .eq("user_id", userId)
      .order("day_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (error) throw error;
  if (dayError) throw dayError;
  const phone = profile?.phone as string | null | undefined;
  if (!profile || !phone || isStopped(phone) || !profile.call_consent_at) return "no_number";
  if (!day?.lesson || isAccepted({ feedback: day.feedback as Feedback | null })) return "no_task";
  // Two more credits are for reading their answer after the call.
  if ((await creditsLeft(userId)) < CALL_RUPEES * 10 + 2) throw new LimitError("user_cap");

  const before = profile.last_call_at as string | null;
  const now = new Date();
  const claim = admin
    .from("profiles")
    .update({ last_call_at: now.toISOString() })
    .eq("user_id", userId)
    // The number may have been taken out in this moment.
    .eq("phone", phone)
    .not("call_consent_at", "is", null)
    .or(`last_call_at.is.null,last_call_at.lt."${new Date(now.getTime() - ONE_DAY_MS).toISOString()}"`)
    .select("user_id");
  const { data: claimed, error: claimError } = await claim;
  if (claimError) throw claimError;
  if (claimed.length === 0) return "today";
  const release = async () => {
    const { error: backError } = await admin
      .from("profiles")
      .update({ last_call_at: before })
      .eq("user_id", userId)
      .eq("last_call_at", now.toISOString());
    if (backError) console.error(backError);
  };

  try {
    await spend(userId, KIND, CALL_RUPEES);
  } catch (spendError) {
    await release();
    throw spendError;
  }
  const lesson = day.lesson as Lesson;
  const code = (lesson.language ?? profile.language) as LanguageCode;
  const { COACH_ORG, COACH_WORKSPACE, COACH_APP, COACH_VERSION, COACH_CONNECTION, COACH_NUMBER, COACH_API_KEY } = process.env;
  // Without an answer nobody knows whether the phone rings, so the price and the mark of today stay.
  const res = await fetch(`${CALLS}/orgs/${COACH_ORG}/workspaces/${COACH_WORKSPACE}/outbounds`, {
    method: "POST",
    headers: { "X-API-Key": COACH_API_KEY ?? "", "Content-Type": "application/json" },
    body: JSON.stringify({
      app_config: {
        app_id: COACH_APP,
        app_version: Number(COACH_VERSION),
        connection_config: { connection_id: COACH_CONNECTION, agent_phone_number: COACH_NUMBER },
        agent_variables: coachFacts(day.topic as Topic, lesson),
        app_overrides: {
          initial_bot_message: callHello[code],
          initial_language_name: languages.find((one) => one.code === code)?.english,
        },
      },
      user_config: { user_phone_number: phone },
      webhook_config: {
        url: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/api/coach/result`,
        metadata: noteFor(userId, day.day_number, phone),
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return "calling";
  console.error("The call was refused", res.status);
  await giveBack(userId, KIND, CALL_RUPEES);
  // A number that Sarvam cannot call stays marked, or somebody could try such numbers without end.
  if (res.status !== 400 && res.status !== 422) await release();
  throw new SarvamAIError({ statusCode: res.status, message: "The call was refused" });
}

// Nobody answered: Sarvam bills nothing. The mark of today stays, so that the phone does not ring again and again.
export const giveCallBack = (userId: string) => giveBack(userId, KIND, CALL_RUPEES);

const STOP_WORDS = /\bstop\b|स्टॉप|स्टाप|স্টপ|સ્ટોપ|સ્ટૉપ|ಸ್ಟಾಪ್|സ്റ്റോപ്പ്|ଷ୍ଟପ୍|ਸਟਾਪ|ਸਟੌਪ|ஸ்டாப்|స్టాప్/i;

// Does the person at the phone want no calls, or is it somebody else? The word itself is found without any AI. The app pays, so that it also works for somebody without credits.
export async function wantsNoCalls(lines: TalkLine[]): Promise<boolean> {
  const said = lines.filter(({ role }) => role === "user").map(({ content }) => content.trim()).filter(Boolean);
  if (said.length === 0) return false;
  if (said.slice(0, 3).some((text) => STOP_WORDS.test(text))) return true;
  const { no_calls } = await judge(
    null,
    { a_phone_call: lines.map(({ role, content }) => `${role === "user" ? "Person" : "Coach"}: ${content}`).join("\n") },
    {
      no_calls: {
        type: "noul",
        instructions: "Does the person say that this is the wrong number, that they did not ask for a call, or that they want no more calls?",
      },
    },
  );
  return no_calls?.type === "noul" && no_calls.noul >= 0.5;
}
