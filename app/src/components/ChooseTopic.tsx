"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

const MAX_TITLE = 200;

export type IdeaCard = {
  title: string;
  learn: string;
  why_you: string;
  pillar: string;
};

export function ChooseTopic({
  n,
  ideas,
  kept,
}: {
  n: number;
  ideas: IdeaCard[];
  kept: IdeaCard[];
}) {
  const router = useRouter();
  const ownId = useId();
  const [ownTitle, setOwnTitle] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const busy = activeKey !== null;
  const blocked = errorCode !== null && blockedCodes.has(errorCode);
  const trimmedOwn = ownTitle.trim();

  async function choose(title: string, key: string) {
    if (busy || blocked) return;
    setActiveKey(key);
    setErrorCode(null);
    try {
      await post(`/api/day/${n}/choose`, { title });
    } catch (err) {
      setErrorCode(err instanceof PostError ? err.code : "failed");
      setActiveKey(null);
    }
    // After a success the buttons stay off until the lesson is on the page.
    router.refresh();
  }

  function handleOwnSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (trimmedOwn.length === 0) return;
    void choose(trimmedOwn, "own");
  }

  function renderCard(idea: IdeaCard, key: string, best: boolean) {
    const isThis = activeKey === key;
    return (
      <article
        key={key}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5"
      >
        <div className="flex flex-col gap-1">
          {best && (
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {en.bestIdea}
            </p>
          )}
          <h2 className="wrap-break-word text-xl font-bold leading-snug tracking-tight text-foreground first-letter:uppercase">
            {idea.title}
          </h2>
        </div>
        <p className="wrap-break-word text-base leading-relaxed text-foreground">
          <span className="font-semibold">{en.ideaLearn}</span> {idea.learn}
        </p>
        <p className="wrap-break-word text-base leading-relaxed text-muted first-letter:uppercase">
          {idea.why_you}
        </p>
        <button
          type="button"
          onClick={() => void choose(idea.title, key)}
          disabled={busy || blocked}
          aria-busy={isThis || undefined}
          className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {isThis ? en.actionRunning : en.ideaTake}
        </button>
      </article>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="wrap-break-word text-2xl font-bold leading-snug tracking-tight text-foreground sm:text-3xl">
          {en.chooseTitle}
        </h1>
        <p className="text-base leading-relaxed text-muted">{en.chooseHint}</p>
      </header>

      <p
        role="status"
        className={
          busy
            ? "rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-foreground"
            : "sr-only"
        }
      >
        {busy ? en.lessonMaking : ""}
      </p>

      {errorCode !== null && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {errorMessages[errorCode] ?? en.errorFailed}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {ideas.map((idea, index) => renderCard(idea, `idea-${index}`, index === 0))}
      </div>

      <form
        onSubmit={handleOwnSubmit}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5"
      >
        <label
          htmlFor={ownId}
          className="text-base font-semibold text-foreground"
        >
          {en.ownTitle}
        </label>
        <textarea
          id={ownId}
          rows={2}
          value={ownTitle}
          onChange={(e) => setOwnTitle(e.target.value)}
          maxLength={MAX_TITLE}
          placeholder={en.ownHint}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
        <button
          type="submit"
          disabled={trimmedOwn.length === 0 || busy || blocked}
          aria-busy={activeKey === "own" || undefined}
          className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {activeKey === "own" ? en.actionRunning : en.ownTake}
        </button>
      </form>

      {kept.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {en.keptTitle}
          </h2>
          <div className="flex flex-col gap-4">
            {kept.map((idea, index) => renderCard(idea, `kept-${index}`, false))}
          </div>
        </section>
      )}
    </div>
  );
}
