"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState } from "react";
import { useDraft } from "@/lib/draft";
import type { CallReply } from "@/lib/phone";
import { PostError, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

type PhoneInfo = {
  number: string | null;
  stopped: boolean;
  daily: boolean;
};

type SaveReply = {
  phone?: string;
  problem?: "number" | "taken" | "stopped";
};

const PRIMARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

const SECONDARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

const PROBLEM_MESSAGES: Record<NonNullable<SaveReply["problem"]>, string> = {
  number: en.phoneWrong,
  taken: en.phoneTaken,
  stopped: en.phoneStopped,
};

function phoneErrorText(code: string): string {
  if (code === "user_cap") return en.phoneCredits;
  return errorMessages[code] ?? en.errorFailed;
}

export function PhoneCoach({
  phone,
  canCall,
  place,
}: {
  phone: PhoneInfo;
  canCall: boolean;
  place: "day" | "profile";
}) {
  const router = useRouter();
  const headingId = useId();
  const inputId = useId();
  const [noCall, setNoCall] = useDraft("draft:nocall");

  const [prevProp, setPrevProp] = useState(phone);
  const [local, setLocal] = useState<{
    number: string | null;
    daily: boolean;
  } | null>(null);
  const [typed, setTyped] = useState("");
  const [consent, setConsent] = useState(false);
  const [daily, setDaily] = useState(false);
  const [busy, setBusy] = useState(false);
  const [callLocked, setCallLocked] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);
  const busyRef = useRef(false);

  if (
    prevProp.number !== phone.number ||
    prevProp.stopped !== phone.stopped ||
    prevProp.daily !== phone.daily
  ) {
    setPrevProp(phone);
    setLocal(null);
  }

  const shownNumber = local !== null ? local.number : phone.number;
  const shownDaily = local !== null ? local.daily : phone.daily;
  const heading = place === "day" ? en.phoneTitle : en.phoneProfile;
  const liveStatus = busy ? en.actionRunning : statusText;

  if (phone.stopped) {
    if (place === "day") return null;
    return (
      <section
        aria-labelledby={headingId}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5"
      >
        <h2
          id={headingId}
          className="text-xl font-bold tracking-tight text-foreground"
        >
          {heading}
        </h2>
        <p className="wrap-break-word text-base leading-relaxed text-foreground">
          {en.phoneStopped}
        </p>
      </section>
    );
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || typed.trim().length === 0 || !consent) return;
    busyRef.current = true;
    setBusy(true);
    setErrorText(null);
    setStatusText("");
    try {
      const reply = await post<SaveReply>("/api/coach/phone", {
        phone: typed,
        consent: true,
        daily,
      });
      if (reply.problem) {
        setErrorText(PROBLEM_MESSAGES[reply.problem]);
        return;
      }
      if (typeof reply.phone === "string") {
        setTyped("");
        setConsent(false);
        setDaily(false);
        setCallLocked(false);
        setLocal({ number: reply.phone, daily });
        router.refresh();
      }
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setErrorText(phoneErrorText(code));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleCall() {
    if (busyRef.current || callLocked) return;
    busyRef.current = true;
    setBusy(true);
    setErrorText(null);
    setStatusText("");
    try {
      const reply = await post<{ call: CallReply }>("/api/coach/call", {});
      if (reply.call === "calling") {
        setCallLocked(true);
        setStatusText(en.phoneCalling);
      } else if (reply.call === "today") {
        setCallLocked(true);
        setStatusText(en.phoneToday);
      } else if (reply.call === "night") {
        setStatusText(en.phoneNight);
      } else if (reply.call === "no_task") {
        setStatusText(en.phoneNoTask);
      } else if (reply.call === "no_number") {
        router.refresh();
      }
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setErrorText(phoneErrorText(code));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorText(null);
    setStatusText("");
    try {
      await post<{ phone: null }>("/api/coach/phone", { phone: null });
      setCallLocked(false);
      setLocal({ number: null, daily: false });
      setStatusText(en.phoneDeleted);
      router.refresh();
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setErrorText(phoneErrorText(code));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const statusElement = (
    <p
      role="status"
      className={
        liveStatus
          ? "wrap-break-word text-sm font-medium text-foreground"
          : "sr-only"
      }
    >
      {liveStatus}
    </p>
  );

  if (shownNumber !== null) {
    return (
      <section
        aria-labelledby={headingId}
        className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
      >
        <div className="flex flex-col gap-1">
          <h2
            id={headingId}
            className="text-xl font-bold tracking-tight text-foreground"
          >
            {heading}
          </h2>
          <p className="wrap-break-word text-base leading-relaxed text-foreground">
            {en.phoneSaved.replace("{number}", () => shownNumber)}
          </p>
          {shownDaily && (
            <p className="wrap-break-word text-sm leading-relaxed text-muted">
              {en.phoneEvening}
            </p>
          )}
        </div>

        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap items-center gap-3">
            {canCall && (
              <button
                type="button"
                onClick={() => void handleCall()}
                disabled={busy || callLocked}
                aria-busy={busy || undefined}
                className={PRIMARY_BUTTON}
              >
                {en.phoneCall}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={busy}
              className={SECONDARY_BUTTON}
            >
              {en.phoneDelete}
            </button>
          </div>
          {canCall && (
            <p className="wrap-break-word text-sm leading-relaxed text-muted">
              {en.phoneCost}
            </p>
          )}
        </div>

        {statusElement}

        {errorText !== null && (
          <p
            role="alert"
            className="wrap-break-word text-sm font-medium text-foreground"
          >
            {errorText}
          </p>
        )}
      </section>
    );
  }

  if (place === "day" && noCall === "yes") {
    return (
      <section
        aria-labelledby={headingId}
        className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-5"
      >
        <h2
          id={headingId}
          className="text-xl font-bold tracking-tight text-foreground"
        >
          {heading}
        </h2>
        <button
          type="button"
          onClick={() => {
            setErrorText(null);
            setNoCall("");
          }}
          className={SECONDARY_BUTTON}
        >
          {en.phoneLater}
        </button>
        {statusElement}
      </section>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2
          id={headingId}
          className="text-xl font-bold tracking-tight text-foreground"
        >
          {heading}
        </h2>
        <p className="wrap-break-word text-base leading-relaxed text-muted">
          {en.phoneHint}
        </p>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label
            htmlFor={inputId}
            className="text-sm font-semibold text-foreground"
          >
            {en.phoneNumber}
          </label>
          <input
            id={inputId}
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            maxLength={40}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-base text-foreground">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            <span className="min-w-0 wrap-break-word leading-snug">
              {en.phoneConsent}
            </span>
          </label>

          <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-base text-foreground">
            <input
              type="checkbox"
              checked={daily}
              onChange={(event) => setDaily(event.target.checked)}
              className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            <span className="min-w-0 wrap-break-word leading-snug">
              {en.phoneDaily}
            </span>
          </label>
        </div>

        <p className="wrap-break-word text-sm leading-relaxed text-muted">
          {en.phonePrivacy}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy || typed.trim().length === 0 || !consent}
            aria-busy={busy || undefined}
            className={PRIMARY_BUTTON}
          >
            {en.phoneSave}
          </button>
          {place === "day" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setErrorText(null);
                setStatusText("");
                setNoCall("yes");
              }}
              className={SECONDARY_BUTTON}
            >
              {en.phoneNotNow}
            </button>
          )}
        </div>
      </form>

      {statusElement}

      {errorText !== null && (
        <p
          role="alert"
          className="wrap-break-word text-sm font-medium text-foreground"
        >
          {errorText}
        </p>
      )}
    </section>
  );
}
