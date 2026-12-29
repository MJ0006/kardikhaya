"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

type Reply =
  | { made: number; total: number; done: boolean }
  | { too_little: true }
  | { unfinished: true };

export function MakeLongVideo({
  n,
  made,
  total,
}: {
  n: number;
  made: number;
  total: number;
}) {
  const router = useRouter();
  const [madeNow, setMadeNow] = useState(made);
  const [totalNow, setTotalNow] = useState(total);
  const [running, setRunning] = useState(false);
  const [nextPart, setNextPart] = useState(() =>
    Math.min(made + 1, Math.max(1, total)),
  );
  const [finished, setFinished] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const runningRef = useRef(false);
  const visitRef = useRef(0);

  // Next.js only hides a page that somebody leaves; bump the visit count so the loop stops before the next call.
  useLayoutEffect(() => {
    const visit = visitRef.current;
    return () => {
      if (visitRef.current === visit) {
        visitRef.current += 1;
      }
    };
  }, []);

  const shownMade = Math.max(made, madeNow);
  const shownTotal = Math.max(total, totalNow);
  const blocked = errorCode !== null && blockedCodes.has(errorCode);
  const buttonLabel = shownMade === 0 ? en.longMake : en.longGoOn;

  async function handleClick() {
    if (runningRef.current || blocked || finished || message !== null) return;
    runningRef.current = true;
    setRunning(true);
    setErrorCode(null);

    const visit = visitRef.current;
    let currentMade = shownMade;
    const maxCalls = shownTotal + 2;

    try {
      for (let calls = 0; calls < maxCalls; calls += 1) {
        if (visit !== visitRef.current) break;
        setNextPart(Math.min(currentMade + 1, shownTotal));

        let reply: Reply;
        try {
          reply = await post<Reply>(`/api/day/${n}/content`, {
            kind: "long_video",
          });
        } catch (err) {
          const code = err instanceof PostError ? err.code : "failed";
          setErrorCode(code);
          break;
        }

        if ("too_little" in reply) {
          setMessage(en.contentTooLittle);
          break;
        }
        if ("unfinished" in reply) {
          setMessage(en.contentUnfinished);
          break;
        }

        currentMade = reply.made;
        setMadeNow((prev) => Math.max(prev, reply.made));
        setTotalNow(reply.total);
        if (reply.done) {
          setFinished(true);
        }
        if (visit !== visitRef.current) break;
        router.refresh();
        if (reply.done) break;
      }
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }

  const statusText =
    message ??
    (running
      ? en.longMaking
          .replace("{n}", String(nextPart))
          .replace("{total}", String(shownTotal))
      : "");

  return (
    <div className="flex flex-col items-start gap-2">
      {message === null && (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={running || blocked || finished}
          aria-busy={running || undefined}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {buttonLabel}
        </button>
      )}
      {message === null && shownMade === 0 && (
        <p className="wrap-break-word text-sm leading-relaxed text-muted">
          {en.longHint}
        </p>
      )}
      <p
        role="status"
        className={
          statusText
            ? "wrap-break-word text-base leading-relaxed text-foreground"
            : "sr-only"
        }
      >
        {statusText}
      </p>
      {errorCode !== null && (
        <p
          role="alert"
          className="wrap-break-word text-sm font-medium text-foreground"
        >
          {errorMessages[errorCode] ?? en.errorFailed}
        </p>
      )}
    </div>
  );
}
