import { HttpError, handle } from "@/lib/http";
import { languages } from "@/lib/languages";
import { createAdminClient } from "@/lib/supabase/admin";

const languageCodes = new Set<string>(languages.map((l) => l.code));

export async function POST(request: Request) {
  return handle(async (userId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }

    const language =
      typeof body === "object" && body !== null && "language" in body
        ? (body as { language: unknown }).language
        : undefined;

    if (typeof language !== "string" || !languageCodes.has(language)) {
      throw new HttpError(400);
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from("profiles")
      .upsert({ user_id: userId, language }, { onConflict: "user_id" });
    if (error) throw error;

    return { ok: true };
  });
}
