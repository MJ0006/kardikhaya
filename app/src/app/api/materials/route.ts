import { clean, HttpError, handle } from "@/lib/http";
import { basicsDone, isMaterial, type Answer } from "@/lib/interview";
import { languages } from "@/lib/languages";
import { fileNumber, LINK_NUMBERS, linkIn, materialNames, notesFrom } from "@/lib/materials";
import { plainPage } from "@/lib/prompts/feedback";
import { readFile } from "@/lib/read-file";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { readPage } from "@/lib/treg";

export const maxDuration = 300;

const MAX_NAME = 200;

// Reads one link or one file of their own, and keeps notes about it next to the answers. The file itself goes.
export async function POST(request: Request) {
  return handle(async (userId) => {
    const body = (await request.json().catch(() => null)) as {
      link?: unknown;
      file?: { path?: unknown; name?: unknown };
    } | null;
    const link = linkIn(body?.link);
    const number = fileNumber(userId, body?.file?.path);
    const path = number === null ? null : (body!.file!.path as string);
    if ((link === null) === (path === null)) {
      throw new HttpError(400);
    }
    const given = body?.file?.name;
    const name = link ?? ((typeof given === "string" && clean(given.slice(0, MAX_NAME))) || "file");

    const supabase = await createClient();
    const load = async () => {
      const { data, error } = await supabase
        .from("answers")
        .select("n, round, topic, level, question, answer, notes, skipped, depth, follows")
        .eq("user_id", userId)
        .order("n", { ascending: true });
      if (error) throw error;
      return data as Answer[];
    };
    const [{ data: profile, error: profileError }, answers] = await Promise.all([
      supabase.from("profiles").select("language").eq("user_id", userId).maybeSingle(),
      load(),
    ]);
    if (profileError) throw profileError;
    const lang = languages.find((l) => l.code === profile?.language);
    if (!lang || !basicsDone(answers)) {
      throw new HttpError(409);
    }

    const isIn = (rows: Answer[]) =>
      rows.some((row) => isMaterial(row) && (link !== null ? row.topic === link : row.n === number));
    if (isIn(answers)) {
      return { names: materialNames(answers) };
    }
    const free =
      link !== null ? LINK_NUMBERS.filter((n) => !answers.some((row) => row.n === n)) : [number!];
    if (free.length === 0) {
      return { names: materialNames(answers), problem: "full" };
    }

    const page = link !== null ? await readPage(userId, link) : null;
    const text = link !== null ? page && plainPage(page) : await readFile(userId, { path: path!, name });
    const notes = text ? await notesFrom(userId, lang.name, answers[0], path, text) : [];

    // The reply got lost, they tapped again, and the first try ended while this one was reading.
    const now = await load();
    if (isIn(now)) {
      return { names: materialNames(now) };
    }

    const admin = createAdminClient();
    let saved: number | null = null;
    for (const n of notes.length > 0 ? free : []) {
      const { data, error } = await admin
        .from("answers")
        .upsert(
          {
            user_id: userId,
            n,
            // As a follow-up of the first round it counts for no question, and the next questions know it.
            round: "basics",
            follows: 1,
            topic: name,
            question: `What does ${name} show about you and your work?`,
            answer: notes.join("\n"),
          },
          { onConflict: "user_id,n", ignoreDuplicates: true },
        )
        .select("n");
      if (error) throw error;
      // Otherwise a second device has taken this number in the meantime.
      if (data.length > 0) {
        saved = n;
        break;
      }
    }
    if (path !== null) {
      const { error } = await admin.storage.from("work").remove([path]);
      if (error) console.error(error);
    }

    let kept = await load();
    // The same link from two devices in the same moment gets two numbers. The first one stays.
    const first = kept.find((row) => isMaterial(row) && row.topic === link)?.n;
    if (link !== null && saved !== null && saved !== first) {
      const { error } = await admin.from("answers").delete().eq("user_id", userId).eq("n", saved);
      if (error) throw error;
      kept = kept.filter((row) => row.n !== saved);
    }

    const problem = !text ? "unread" : notes.length === 0 ? "nothing" : "full";
    return { names: materialNames(kept), ...(!isIn(kept) && { problem }) };
  });
}
