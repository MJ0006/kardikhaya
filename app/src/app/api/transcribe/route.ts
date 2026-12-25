import { HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import { transcribe } from "@/lib/sarvam";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  return handle(async (userId) => {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new HttpError(400);
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) {
      throw new HttpError(400);
    }

    const supabase = await createClient();
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("language")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!profile) {
      throw new HttpError(409);
    }

    const lang = languages.find((l) => l.code === profile.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${profile.language}`);
    }

    const text = await transcribe(userId, file, lang.dictate);
    return { text };
  });
}
