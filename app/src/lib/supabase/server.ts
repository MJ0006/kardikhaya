import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Ignored when called from a Server Component.
          }
        },
      },
    },
  );
}

export async function getUserId(): Promise<string | null> {
  // Supabase reads the clock, which Next.js only allows at request time.
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  // Supabase also takes sign-ups by email. Every account gets free credits, so only Google accounts count.
  const claims = data?.claims;
  return claims?.app_metadata?.providers?.includes("google") ? claims.sub : null;
}
