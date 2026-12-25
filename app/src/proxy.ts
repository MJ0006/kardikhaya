import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  // Google login only works on the main address, so every other Vercel address goes there first.
  const mainHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (
    process.env.VERCEL_ENV === "production" &&
    mainHost &&
    request.headers.get("host") !== mainHost
  ) {
    const { pathname, search } = request.nextUrl;
    return NextResponse.redirect(new URL(pathname + search, `https://${mainHost}`));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|manifest\\.webmanifest$|.*\\.(?:svg|png|jpg|ico)$).*)",
  ],
};
