import { isPhoto, type SentFile } from "./file-types";
import { createAdminClient } from "./supabase/admin";

const AN_HOUR_S = 60 * 60;

export type FileLink = { name: string; photo: boolean; url: string | null };

// What the day page shows of the files. They stay private: each link works for an hour.
export async function fileLinks(files: SentFile[]): Promise<FileLink[]> {
  if (files.length === 0) return [];
  const { data, error } = await createAdminClient()
    .storage.from("work")
    .createSignedUrls(files.map((file) => file.path), AN_HOUR_S);
  // The page still shows the names.
  if (error) console.error(error);
  return files.map(({ path, name }, i) => ({
    name,
    photo: isPhoto(path),
    url: data?.[i]?.signedUrl ?? null,
  }));
}
