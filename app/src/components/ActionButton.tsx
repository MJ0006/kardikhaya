"use client";

import { useState } from "react";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

export function ActionButton({
  label,
  url,
  body,
  disabled,
  onDone,
}: {
  label: string;
  url: string;
  body: unknown;
  disabled?: boolean;
  onDone: (reply: unknown) => void;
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
      const reply = await post(url, body);
      onDone(reply);
    } catch (err) {
      setErrorCode(err instanceof PostError ? err.code : "failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={Boolean(disabled) || running || blocked}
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
