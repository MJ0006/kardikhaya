"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import { type TalkState, startTalk } from "@/lib/talk";
import en from "@/messages/en.json";

const PRIMARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

const SECONDARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

function talkErrorText(code: string): string {
  if (code === "mic") return en.micBlocked;
  if (code === "user_cap") return en.coachCredits;
  if (code === "failed") return en.coachFailed;
  return errorMessages[code] ?? en.errorFailed;
}

export function Coach({
  n,
  talker,
  language,
  facts,
  learned,
  canTalk,
}: {
  n: number;
  talker: string;
  language: string;
  facts: Record<string, string>;
  learned: string | null;
  canTalk: boolean;
}) {
  const [talkState, setTalkState] = useState<TalkState | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [nothing, setNothing] = useState(false);
  const [unsaved, setUnsaved] = useState<{
    talk: string;
    error: string;
  } | null>(null);
  const [latest, setLatest] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  // Leaving the page ends the talk, also when Next.js only hides it. So does accepted work, because the button goes away then.
  useLayoutEffect(
    () => () => {
      stopRef.current?.();
    },
    [canTalk],
  );

  async function saveTalk(talk: string) {
    setSaving(true);
    setUnsaved(null);
    setNothing(false);
    try {
      const reply = await post<{ learned: string | null }>(
        `/api/day/${n}/checkin`,
        { talk },
      );
      if (reply.learned) {
        setLatest(reply.learned);
      } else {
        setNothing(true);
      }
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setUnsaved({ talk, error: code });
    } finally {
      setSaving(false);
    }
  }

  function handleTalk() {
    if (talkState !== null) {
      stopRef.current?.();
      return;
    }
    if (saving || blocked) return;
    setErrorCode(null);
    setNothing(false);
    setUnsaved(null);
    stopRef.current = startTalk({
      n,
      talker,
      language,
      facts,
      onState: (next) => setTalkState(next),
      onEnd: (end) => {
        stopRef.current = null;
        setTalkState(null);
        if (end.error) {
          setErrorCode(end.error);
          return;
        }
        if (!end.talk) return;
        void saveTalk(end.talk);
      },
    });
  }

  const talking = talkState !== null;
  const shown = latest ?? learned;
  const blocked =
    (errorCode !== null && blockedCodes.has(errorCode)) ||
    (unsaved !== null && blockedCodes.has(unsaved.error));

  if (!canTalk && !shown) return null;

  const buttonLabel = talking
    ? en.coachStop
    : shown
      ? en.coachAgain
      : en.coachStart;

  const statusText =
    talkState === "connecting"
      ? en.coachConnecting
      : talkState === "speaking"
        ? en.coachSpeaking
        : talkState === "listening"
          ? en.coachListening
          : saving
            ? en.coachSaving
            : nothing
              ? en.coachNothing
              : "";

  const LearnedHeading = canTalk ? "h3" : "h2";

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
      {canTalk && (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {en.coachTitle}
            </h2>
            <p className="wrap-break-word text-base leading-relaxed text-muted">
              {en.coachHint}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2">
            <button
              type="button"
              onClick={handleTalk}
              disabled={saving || (!talking && blocked)}
              aria-busy={saving || undefined}
              className={talking ? SECONDARY_BUTTON : PRIMARY_BUTTON}
            >
              {buttonLabel}
            </button>
            <p className="wrap-break-word text-sm leading-relaxed text-muted">
              {en.coachCost}
            </p>
            <p
              role="status"
              className="flex items-center gap-2 text-sm leading-relaxed text-foreground"
            >
              {talking && (
                <span
                  aria-hidden="true"
                  className={
                    talkState === "speaking"
                      ? "size-3 shrink-0 rounded-full bg-accent"
                      : talkState === "listening"
                        ? "size-3 shrink-0 rounded-full border-2 border-foreground motion-safe:animate-pulse"
                        : "size-3 shrink-0 rounded-full border-2 border-foreground"
                  }
                />
              )}
              <span className="min-w-0 wrap-break-word">{statusText}</span>
            </p>
          </div>

          {errorCode !== null && (
            <p
              role="alert"
              className="wrap-break-word text-sm font-medium text-foreground"
            >
              {talkErrorText(errorCode)}
            </p>
          )}

          {unsaved !== null && (
            <div className="flex flex-col items-start gap-2">
              <div
                role="alert"
                className="flex flex-col gap-1 wrap-break-word text-sm font-medium text-foreground"
              >
                <p>{en.coachUnsaved}</p>
                <p>{errorMessages[unsaved.error] ?? en.errorFailed}</p>
              </div>
              <button
                type="button"
                onClick={() => void saveTalk(unsaved.talk)}
                disabled={saving}
                className={SECONDARY_BUTTON}
              >
                {en.tryAgain}
              </button>
            </div>
          )}
        </>
      )}

      {shown && (
        <div
          className={
            canTalk
              ? "flex flex-col gap-2 border-t border-border pt-4"
              : "flex flex-col gap-2"
          }
        >
          <LearnedHeading className="text-sm font-bold text-foreground">
            {en.coachLearned}
          </LearnedHeading>
          <p className="whitespace-pre-wrap wrap-break-word text-base leading-relaxed text-foreground">
            {shown}
          </p>
        </div>
      )}
    </section>
  );
}
