import { HttpError, handle } from "@/lib/http";
import { transcribe } from "@/lib/sarvam";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_BYTES = 2 * 1024 * 1024;
// VoiceInput records 64,000 bits a second.
const BYTES_PER_SECOND = 8_000;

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
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!profile) {
      throw new HttpError(409);
    }

    const text = await transcribe(
      userId,
      file,
      Math.ceil(file.size / BYTES_PER_SECOND),
    );
    return { text };
  });
}
