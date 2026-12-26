"use client";

import { useEffect, useRef, useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import { VoiceInput } from "@/components/VoiceInput";
import { useDraft } from "@/lib/draft";
import type { Question } from "@/lib/interview";
import en from "@/messages/en.json";

const MAX_ANSWER = 100_000;
const BASICS_TOTAL = 4;

export function Interview({
  userId,
  initialQuestion,
}: {
  userId: string;
  initialQuestion: Question | null;
}) {
  const [question, setQuestion] = useState<Question | null>(initialQuestion);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusNextRef = useRef(false);

  const draftKey = `draft:${userId}:answer:${question?.n ?? "done"}`;
  const [text, setText] = useDraft(draftKey);

  useEffect(() => {
    if (focusNextRef.current) {
      focusNextRef.current = false;
      headingRef.current?.focus();
    }
  }, [question]);

  if (!question) {
    return (
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-foreground outline-none sm:text-3xl"
        >
          {en.interviewSaved}
        </h1>
      </section>
    );
  }

  const trimmedLength = text.trim().length;
  const empty = trimmedLength === 0;
  const tooLong = trimmedLength > MAX_ANSWER;

  function handleSaved(reply: unknown) {
    setText("");
    focusNextRef.current = true;
    const data = reply as { done?: boolean } | Question;
    setQuestion("done" in data && data.done ? null : (data as Question));
  }

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.roundBasics}
        </p>
        <p className="text-sm font-medium text-muted">
          {en.questionOf
            .replace("{n}", String(question.n))
            .replace("{total}", String(BASICS_TOTAL))}
        </p>
      </div>

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-bold leading-snug tracking-tight text-foreground outline-none sm:text-3xl"
      >
        {question.question}
      </h1>

      <VoiceInput
        key={question.n}
        label={en.answerLabel}
        text={text}
        setText={setText}
        onBusy={setBusy}
      />

      {tooLong && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {en.answerTooLong}
        </p>
      )}

      <ActionButton
        key={`save-${question.n}`}
        label={en.saveAnswer}
        url="/api/interview"
        body={{ n: question.n, answer: text }}
        disabled={busy || empty || tooLong}
        onDone={handleSaved}
      />
    </section>
  );
}
