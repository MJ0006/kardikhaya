"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { SentFile } from "@/lib/file-types";
import { errorMessages, post, PostError } from "@/lib/post";
import { sendMaterial } from "@/lib/send-file";
import en from "@/messages/en.json";

type Reply = { names: string[]; problem?: "unread" | "nothing" | "full" };
type Phase = "idle" | "sending" | "reading" | "added";

const problemErrors: Record<NonNullable<Reply["problem"]>, string> = {
  unread: en.materialUnread,
  nothing: en.materialNothing,
  full: en.materialFull,
};

const uploadErrors: Record<string, string> = {
  file_kind: en.fileKind,
  file_size: en.fileSize,
  file_photo: en.filePhoto,
  wrong_state: en.materialFull,
  failed: en.fileFailed,
};

const secondButton =
  "inline-flex min-h-11 items-center justify-center self-start rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

export function Materials({
  names,
  onNames,
}: {
  names: string[];
  onNames: (names: string[]) => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const linkId = useId();
  const linkHintId = useId();
  const fileHintId = useId();

  const [link, setLink] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<SentFile | null>(null);

  useEffect(() => {
    if (window.location.hash === "#work") {
      sectionRef.current?.scrollIntoView();
    }
  }, []);

  const busy = phase === "sending" || phase === "reading";
  const statusText =
    phase === "sending"
      ? en.fileSending
      : phase === "reading"
        ? en.materialReading
        : phase === "added"
          ? en.materialAdded
          : "";

  async function submitLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || link.trim().length === 0) return;
    setError(null);
    setPending(null);
    setPhase("reading");
    try {
      const reply = await post<Reply>("/api/materials", { link });
      onNames(reply.names);
      if (reply.problem) {
        setError(problemErrors[reply.problem]);
        setPhase("idle");
      } else {
        // The next link may already be typed while this one was read.
        setLink((typed) => (typed === link ? "" : typed));
        setPhase("added");
      }
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setError(
        code === "bad_input"
          ? en.materialBadLink
          : (errorMessages[code] ?? en.errorFailed),
      );
      setPhase("idle");
    }
  }

  async function readFile(sent: SentFile) {
    setError(null);
    setPhase("reading");
    try {
      const reply = await post<Reply>("/api/materials", { file: sent });
      setPending(null);
      onNames(reply.names);
      if (reply.problem) {
        setError(problemErrors[reply.problem]);
        setPhase("idle");
      } else {
        setPhase("added");
      }
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setPending(sent);
      setError(errorMessages[code] ?? en.errorFailed);
      setPhase("idle");
    }
  }

  async function addFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || busy) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setError(null);
    setPending(null);
    setPhase("sending");
    let sent: SentFile;
    try {
      sent = await sendMaterial(file);
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setError(uploadErrors[code] ?? errorMessages[code] ?? en.errorFailed);
      setPhase("idle");
      return;
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
    await readFile(sent);
  }

  return (
    <section
      ref={sectionRef}
      id="work"
      className="scroll-mt-4 flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {en.materialTitle}
        </h2>
        <p className="text-sm leading-relaxed text-muted">{en.materialHint}</p>
      </div>

      {names.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-foreground">
            {en.materialList}
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-foreground">
            {names.map((name, index) => (
              <li key={`${index}:${name}`} className="wrap-anywhere">
                {name}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={submitLink} className="flex flex-col gap-2">
        <label htmlFor={linkId} className="text-sm font-semibold text-foreground">
          {en.materialLink}
        </label>
        <input
          id={linkId}
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={500}
          value={link}
          onChange={(event) => setLink(event.target.value)}
          aria-describedby={linkHintId}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
        <p id={linkHintId} className="text-sm leading-relaxed text-muted">
          {en.materialLinkHint}
        </p>
        <button
          type="submit"
          disabled={busy || link.trim().length === 0}
          className={secondButton}
        >
          {en.materialRead}
        </button>
      </form>

      <div className="flex flex-col gap-2">
        <p id={fileHintId} className="text-sm leading-relaxed text-muted">
          {en.materialFileHint}
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,.docx"
          onChange={addFile}
          className="hidden"
          tabIndex={-1}
        />
        <button
          type="button"
          disabled={busy}
          aria-describedby={fileHintId}
          onClick={() => fileInputRef.current?.click()}
          className={secondButton}
        >
          {en.fileAdd}
        </button>
      </div>

      <p className="text-sm leading-relaxed text-muted">{en.materialPrivacy}</p>

      <p
        role="status"
        className={statusText ? "text-sm font-medium text-foreground" : "sr-only"}
      >
        {statusText}
      </p>

      {error !== null && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm font-medium text-foreground">
            {error}
          </p>
          {pending !== null && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void readFile(pending)}
              className={secondButton}
            >
              {en.tryAgain}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
