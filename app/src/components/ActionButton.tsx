"use client";

import { useState } from "react";
import en from "@/messages/en.json";

const errorMessages: Record<string, string> = {
  signed_out: en.errorSignedOut,
  bad_input: en.errorBadInput,
  wrong_state: en.errorWrongState,
  user_cap: en.errorUserCap,
  app_cap: en.errorAppCap,
  out_of_credit: en.errorOutOfCredit,
  failed: en.errorFailed,
};

const blockedCodes = new Set(["user_cap", "app_cap", "out_of_credit"]);

export function ActionButton({
  label,
  url,
  body,
  onDone,
}: {
  label: string;
  url: string;
  body: unknown;
  onDone: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const blocked = errorCode !== null && blockedCodes.has(errorCode);
  const buttonText = running
    ? en.actionRunning
    : errorCode === "failed"
      ? en.tryAgain
      : label;

  async function handleClick() {
    setRunning(true);
    setErrorCode(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        onDone();
        return;
      }
      let code = "failed";
      try {
        const data = (await response.json()) as { error?: unknown };
        if (typeof data.error === "string") {
          code = data.error;
        }
      } catch {
        code = "failed";
      }
      setErrorCode(code);
    } catch {
      setErrorCode("failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={running || blocked}
        aria-busy={running || undefined}
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        {buttonText}
      </button>
      {errorCode !== null && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {errorMessages[errorCode] ?? en.errorFailed}
        </p>
      )}
    </div>
  );
}
