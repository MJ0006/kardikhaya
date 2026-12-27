"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

export function ActionButton({
  label,
  url,
  body,
  method,
  auto,
  disabled,
  errors,
  onStart,
  onDone,
  onError,
}: {
  label: string;
  url: string;
  body: unknown;
  method?: "POST" | "PATCH";
  auto?: boolean;
  disabled?: boolean;
  errors?: Record<string, string>;
  onStart?: () => void;
  onDone: (reply: unknown) => void;
  onError?: (code: string) => void;
}) {
  const [running, setRunning] = useState(Boolean(auto));
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const started = useRef(false);

  const blocked = errorCode !== null && blockedCodes.has(errorCode);
  const buttonText = running
    ? en.actionRunning
    : errorCode === "failed"
      ? en.tryAgain
      : label;

  async function run() {
    onStart?.();
    try {
      const reply = await post(url, body, method);
      onDone(reply);
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setErrorCode(code);
      onError?.(code);
    } finally {
      setRunning(false);
    }
  }

  // With auto it presses itself once.
  const startAlone = useEffectEvent(() => {
    if (auto && !started.current) {
      started.current = true;
      void run();
    }
  });
  useEffect(() => startAlone(), []);

  function handleClick() {
    setRunning(true);
    setErrorCode(null);
    void run();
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
          {errors?.[errorCode] ?? errorMessages[errorCode] ?? en.errorFailed}
        </p>
      )}
    </div>
  );
}
