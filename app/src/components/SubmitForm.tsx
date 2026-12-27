"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { ActionButton } from "@/components/ActionButton";
import { VoiceInput } from "@/components/VoiceInput";
import { useDraft } from "@/lib/draft";
import { errorMessages, PostError } from "@/lib/post";
import { chosenFiles, sendFile } from "@/lib/send-file";
import en from "@/messages/en.json";

const MAX_WORK = 100_000;
const MAX_FIELD = 500;
const MAX_NOTE = 300;

const fileErrors: Record<string, string> = {
  file_kind: en.fileKind,
  file_many: en.fileMany,
  file_size: en.fileSize,
  file_photo: en.filePhoto,
  failed: en.fileFailed,
};

const RECORD_KINDS = [
  { id: "camera", label: en.recordCamera },
  { id: "screen", label: en.recordScreen },
  { id: "hands", label: en.recordHands },
] as const;

type RecordKind = (typeof RECORD_KINDS)[number]["id"];

export function SubmitForm({
  userId,
  n,
  seen,
}: {
  userId: string;
  n: number;
  seen: string | null;
}) {
  const router = useRouter();
  const linkId = useId();
  const linkHintId = useId();
  const fileHintId = useId();
  const ownId = useId();
  const noteId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const prefix = `draft:${userId}:work:${n}:`;
  const [text, setText] = useDraft(`${prefix}text`);
  const [link, setLink] = useDraft(`${prefix}link`);
  const [filesDraft, setFilesDraft] = useDraft(`${prefix}files`);
  const [own, setOwn] = useDraft(`${prefix}own`);
  const [kinds, setKinds] = useDraft(`${prefix}kinds`);
  const [note, setNote] = useDraft(`${prefix}note`);

  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const files = chosenFiles(filesDraft);

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;
    setFileError(null);
    setSending(true);
    let current = files;
    try {
      for (const file of selected) {
        const sent = await sendFile(n, file, current);
        current = [...current, sent];
        setFilesDraft(JSON.stringify(current));
      }
    } catch (err) {
      const code = err instanceof PostError ? err.code : "failed";
      setFileError(fileErrors[code] ?? errorMessages[code] ?? en.errorFailed);
    } finally {
      setSending(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function removeFile(path: string) {
    const next = files.filter((file) => file.path !== path);
    setFilesDraft(next.length === 0 ? "" : JSON.stringify(next));
    setFileError(null);
  }

  const chosenSet = new Set(kinds.split(",").filter(Boolean));
  const chosen = RECORD_KINDS.map((k) => k.id).filter((id) =>
    chosenSet.has(id),
  );

  function toggleKind(id: RecordKind) {
    const nextSet = new Set<RecordKind>(chosen);
    if (nextSet.has(id)) nextSet.delete(id);
    else nextSet.add(id);
    setKinds(
      RECORD_KINDS.map((k) => k.id)
        .filter((k) => nextSet.has(k))
        .join(","),
    );
  }

  const trimmedNote = note.trim();
  const kindsText = chosen.join(", ");
  const recorded =
    kindsText && trimmedNote
      ? `${kindsText}: ${trimmedNote}`
      : kindsText || trimmedNote;

  const textLength = text.trim().length;
  const tooLong = textLength > MAX_WORK;
  const empty =
    textLength === 0 && link.trim().length === 0 && files.length === 0;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {en.workTitle}
        </h2>
        <p className="text-sm leading-relaxed text-muted">{en.workHint}</p>
      </div>

      <VoiceInput
        label={en.workLabel}
        text={text}
        setText={setText}
        onBusy={setBusy}
      />

      <div className="flex flex-col gap-2">
        <label htmlFor={linkId} className="text-sm font-semibold text-foreground">
          {en.linkLabel}
        </label>
        <input
          id={linkId}
          type="url"
          inputMode="url"
          maxLength={MAX_FIELD}
          value={link}
          onChange={(event) => setLink(event.target.value)}
          aria-describedby={linkHintId}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
        <p id={linkHintId} className="text-sm leading-relaxed text-muted">
          {en.linkHint}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-foreground">{en.fileLabel}</p>
        <p id={fileHintId} className="text-sm leading-relaxed text-muted">
          {en.fileHint}
        </p>
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((file) => (
              <li
                key={file.path}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-1"
              >
                <span className="min-w-0 wrap-break-word text-sm text-foreground">
                  {file.name}
                </span>
                <button
                  type="button"
                  disabled={sending}
                  aria-label={`${en.fileRemove} ${file.name}`}
                  onClick={() => removeFile(file.path)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center px-2 text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
                >
                  {en.fileRemove}
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.docx"
          onChange={addFiles}
          className="hidden"
          tabIndex={-1}
        />
        <button
          type="button"
          disabled={sending}
          aria-busy={sending || undefined}
          aria-describedby={fileHintId}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-11 items-center justify-center self-start rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {sending ? en.fileSending : en.fileAdd}
        </button>
        {fileError !== null && (
          <p role="alert" className="text-sm font-medium text-foreground">
            {fileError}
          </p>
        )}
      </div>

      <details className="rounded-xl border border-border bg-background">
        <summary className="min-h-11 cursor-pointer px-4 py-2.5 text-sm font-semibold leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          {en.ownTaskTitle}
        </summary>
        <div className="flex flex-col gap-2 px-4 pb-4 pt-1">
          <label htmlFor={ownId} className="text-sm font-semibold text-foreground">
            {en.ownTaskLabel}
          </label>
          <textarea
            id={ownId}
            rows={2}
            maxLength={MAX_FIELD}
            value={own}
            onChange={(event) => setOwn(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </div>
      </details>

      <details className="rounded-xl border border-border bg-background">
        <summary className="min-h-11 cursor-pointer px-4 py-2.5 text-sm font-semibold leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          {en.recordedTitle}
        </summary>
        <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
          <p className="text-sm leading-relaxed text-muted">{en.recordedHint}</p>
          <div className="flex flex-col">
            {RECORD_KINDS.map((kind) => (
              <label
                key={kind.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-foreground"
              >
                <input
                  type="checkbox"
                  checked={chosenSet.has(kind.id)}
                  onChange={() => toggleKind(kind.id)}
                  className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                />
                <span>{kind.label}</span>
              </label>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <label
              htmlFor={noteId}
              className="text-sm font-semibold text-foreground"
            >
              {en.recordedNote}
            </label>
            <input
              id={noteId}
              type="text"
              maxLength={MAX_NOTE}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
          </div>
        </div>
      </details>

      {tooLong && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {en.workTooLong}
        </p>
      )}

      <ActionButton
        label={en.sendWork}
        url={`/api/day/${n}/submit`}
        body={{
          text,
          link,
          files: files.map(({ path, name }) => ({ path, name })),
          own_task: own,
          recorded,
          seen,
        }}
        disabled={busy || sending || empty || tooLong}
        errors={{ wrong_state: en.workChanged, bad_input: en.workBadInput }}
        onStart={() => setReading(true)}
        onDone={(reply) => {
          setReading(false);
          const { applied } = reply as { applied: string };
          if (applied !== "no") {
            setText("");
            setLink("");
            setFilesDraft("");
            setOwn("");
            setKinds("");
            setNote("");
          }
          router.refresh();
        }}
        onError={() => {
          setReading(false);
          router.refresh();
        }}
      />

      <p
        role="status"
        className={reading ? "text-sm font-medium text-foreground" : "sr-only"}
      >
        {reading ? en.workReading : ""}
      </p>
    </section>
  );
}
