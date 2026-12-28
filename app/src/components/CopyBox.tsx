"use client";

import { useEffect, useRef, useState } from "react";
import { xLength } from "@/lib/fit";
import en from "@/messages/en.json";

export function CopyBox({
  label,
  text,
  most,
}: {
  label: string;
  text: string;
  most: number;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setCopied(false);
    };
  }, []);

  async function handleCopy() {
    setFailed(false);
    if (!navigator.clipboard?.writeText) {
      setFailed(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      if (!mountedRef.current) return;
      setCopied(true);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 2000);
    } catch {
      if (!mountedRef.current) return;
      setFailed(true);
    }
  }

  const lengthText = en.textLength
    .replace("{n}", String(xLength(text)))
    .replace("{most}", String(most));

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
      <p className="wrap-break-word text-sm font-bold text-muted">{label}</p>
      <p className="whitespace-pre-wrap wrap-break-word text-base leading-relaxed text-foreground">
        {text}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm tabular-nums text-muted">{lengthText}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={copied ? undefined : `${label}: ${en.copy}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {copied ? en.copied : en.copy}
        </button>
      </div>
      {failed && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {en.copyFailed}
        </p>
      )}
    </div>
  );
}
