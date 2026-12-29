"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { clearDrafts } from "@/lib/draft";
import en from "@/messages/en.json";

// A quarter of all the code of the start page, and only needed after a tap.
const loadClient = async () => (await import("@/lib/supabase/browser")).createClient();

export function SignInButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleClick() {
    setBusy(true);
    setFailed(false);
    try {
      const supabase = await loadClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: location.origin + "/auth/callback" },
      });
      if (error) {
        setFailed(true);
        setBusy(false);
      }
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-busy={busy || undefined}
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        {en.signIn}
      </button>
      {failed && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {en.errorFailed}
        </p>
      )}
    </div>
  );
}

export function SignOutButton() {
  const router = useRouter();

  async function handleClick() {
    const supabase = await loadClient();
    const { error } = await supabase.auth.signOut();
    if (!error) clearDrafts();
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-sm font-medium text-muted underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {en.signOut}
    </button>
  );
}
