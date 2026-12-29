import { fileTypes, MAX_FILE_BYTES, type FileKind } from "@/lib/file-types";
import { HttpError, handle } from "@/lib/http";
import { FILE_NUMBERS, materialFolder } from "@/lib/materials";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const AN_HOUR = 60 * 60 * 1000;

// Gives a one-time link for a file of their own, as for the work of a day.
export async function POST(request: Request) {
  return handle(async (userId) => {
    const body = (await request.json().catch(() => null)) as { type?: unknown; size?: unknown } | null;
    const kind = (Object.keys(fileTypes) as FileKind[]).find((k) => fileTypes[k] === body?.type);
    const size = body?.size;
    if (!kind || typeof size !== "number" || size <= 0 || size > MAX_FILE_BYTES) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: rows, error: rowsError } = await supabase
      .from("answers")
      .select("n")
      .eq("user_id", userId)
      .in("n", FILE_NUMBERS);
    if (rowsError) throw rowsError;

    const folder = materialFolder(userId);
    const work = createAdminClient().storage.from("work");
    const { data: there, error: listError } = await work.list(folder.slice(0, -1));
    if (listError) throw listError;
    // A file goes as soon as it is read. What is still here after an hour was given up.
    const read = rows.map(({ n }) => String(n));
    const files = there.map(({ name, created_at }) => {
      const number = name.split(".")[0];
      return { name, number, old: read.includes(number) || Date.now() - Date.parse(created_at ?? "") > AN_HOUR };
    });
    const old = files.filter((file) => file.old).map(({ name }) => folder + name);
    if (old.length > 0) await work.remove(old);

    // Any free one, so that two devices rarely get the same. The storage never replaces a file.
    const taken = [...read, ...files.filter((file) => !file.old).map(({ number }) => number)];
    const free = FILE_NUMBERS.filter((n) => !taken.includes(String(n)));
    if (free.length === 0) {
      throw new HttpError(409);
    }
    const n = free[Math.floor(Math.random() * free.length)];
    const { data, error } = await work.createSignedUploadUrl(`${folder}${n}.${kind}`);
    if (error) throw error;
    return { path: data.path, token: data.token };
  });
}
