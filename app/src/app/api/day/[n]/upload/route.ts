import { isAccepted } from "@/lib/days";
import { fileTypes, MAX_FILE_BYTES, type FileKind, type SentFile } from "@/lib/file-types";
import { HttpError, handle } from "@/lib/http";
import type { Feedback } from "@/lib/prompts/feedback";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const MOST_FILES = 12;
// Each file gets one of a few names. Counting the files that are there was not enough: whoever asked for 40 links first could send 40 files.
const NAMES = Array.from(
  { length: MOST_FILES },
  (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
);
const A_DAY = 24 * 60 * 60 * 1000;

// Gives a one-time link. The file goes straight to the storage, because our server takes 4 MB at most.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ n: string }> },
) {
  return handle(async (userId) => {
    const { n: rawN } = await params;
    const n = /^[1-9]\d{0,5}$/.test(rawN) ? Number(rawN) : null;
    const body = (await request.json().catch(() => null)) as { type?: unknown; size?: unknown } | null;
    const kind = (Object.keys(fileTypes) as FileKind[]).find((k) => fileTypes[k] === body?.type);
    const size = body?.size;
    if (n === null || !kind || typeof size !== "number" || size <= 0 || size > MAX_FILE_BYTES) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: day, error: dayError } = await supabase
      .from("days")
      .select("lesson, feedback, files")
      .eq("user_id", userId)
      .eq("day_number", n)
      .maybeSingle();
    if (dayError) throw dayError;
    if (!day?.lesson || isAccepted(day as { feedback: Feedback | null })) {
      throw new HttpError(409);
    }

    const work = createAdminClient().storage.from("work");
    const folder = `${userId}/${n}`;
    const { data: there, error: listError } = await work.list(folder);
    if (listError) throw listError;
    // Files that were chosen and never handed in go after a day.
    const used = new Set(((day.files ?? []) as SentFile[]).map((file) => file.path));
    const old = there
      .filter((file) => Date.now() - Date.parse(file.created_at ?? "") > A_DAY)
      .map((file) => `${folder}/${file.name}`)
      .filter((path) => !used.has(path));
    if (old.length > 0) await work.remove(old);
    if (there.length - old.length >= MOST_FILES) {
      throw new HttpError(409);
    }

    // Any free one, so that two devices rarely get the same. The storage never replaces a file.
    const taken = new Set(there.map((file) => file.name.split(".")[0]));
    const free = NAMES.filter((name) => !taken.has(name));
    if (free.length === 0) {
      throw new HttpError(409);
    }
    const name = free[Math.floor(Math.random() * free.length)];
    const { data, error } = await work.createSignedUploadUrl(`${folder}/${name}.${kind}`);
    if (error) throw error;
    return { path: data.path, token: data.token };
  });
}
