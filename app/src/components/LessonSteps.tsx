"use client";

import { useEffect, useRef, useState } from "react";
import { StepVideo } from "@/components/StepVideo";
import { capitals } from "@/lib/languages";
import type { Page } from "@/lib/pick";
import type { Part } from "@/lib/prompts/teach";
import en from "@/messages/en.json";

export function LessonSteps({
  n,
  parts,
  links,
  heading,
}: {
  n: number;
  parts: Part[];
  links: Page[];
  heading: "h2" | "h3";
}) {
  const [current, setCurrent] = useState(0);
  const [tapped, setTapped] = useState<Record<number, number[]>>({});
  const movedRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!movedRef.current) return;
    movedRef.current = false;
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const part = parts[current];
  if (!part) return null;

  const Heading = heading;
  const headingClass =
    heading === "h2"
      ? "scroll-mt-4 wrap-break-word text-xl font-bold leading-snug tracking-tight text-foreground outline-none first-letter:uppercase"
      : "scroll-mt-4 wrap-break-word text-lg font-bold leading-snug tracking-tight text-foreground outline-none first-letter:uppercase";

  const link = part.source !== undefined ? links[part.source] : undefined;
  const linkTitle = link
    ? link.title.trim().length > 0
      ? link.title
      : link.url
    : "";

  const ask = part.ask;
  const picked = tapped[current] ?? [];
  const solved = ask !== undefined && picked.includes(ask.right);
  const isLast = current === parts.length - 1;

  function goTo(index: number) {
    movedRef.current = true;
    setCurrent(index);
  }

  function handleAnswer(index: number) {
    if (!ask || solved) return;
    setTapped((prev) => {
      const list = prev[current] ?? [];
      if (list.includes(index)) return prev;
      return { ...prev, [current]: [...list, index] };
    });
  }

  return (
    <div className="flex flex-col gap-4 border-y border-border py-4">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold text-muted">
          {en.stepOf
            .replace("{n}", String(current + 1))
            .replace("{total}", String(parts.length))}
        </p>
        <div aria-hidden="true" className="flex gap-1.5">
          {parts.map((_, index) => (
            <div
              key={index}
              className={`h-2 flex-1 rounded-full ${index <= current ? "bg-accent" : "bg-border"}`}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Heading ref={titleRef} tabIndex={-1} className={headingClass}>
          {part.title}
        </Heading>
        <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
          {capitals(part.teach)}
        </p>
      </div>

      {link &&
        (link.video ? (
          <div className="flex flex-col gap-2">
            <p className="wrap-break-word text-sm text-muted">{linkTitle}</p>
            <StepVideo
              key={current}
              video={link.video}
              at={part.at ?? 0}
              title={linkTitle}
            />
          </div>
        ) : (
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 flex-col justify-center rounded-xl border border-border bg-background px-4 py-2.5 transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="text-sm text-muted">{en.stepRead}</span>
            <span className="wrap-break-word text-base font-semibold text-foreground underline underline-offset-4">
              {linkTitle}
            </span>
            <span className="wrap-break-word text-sm text-muted">
              {link.url.split("/")[2]}
            </span>
          </a>
        ))}

      {ask && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
          <p className="wrap-break-word text-base font-bold leading-snug text-foreground">
            {ask.question}
          </p>
          <div className="flex flex-col gap-2">
            {ask.answers.map((answer, index) => {
              const wasPicked = picked.includes(index);
              const isRight = wasPicked && index === ask.right;
              const isWrong = wasPicked && index !== ask.right;
              const disabled = solved || isWrong;
              const style = isRight
                ? "border border-accent bg-accent text-accent-foreground"
                : isWrong
                  ? "border border-border bg-surface text-muted line-through opacity-75"
                  : solved
                    ? "border border-border bg-surface text-muted opacity-60"
                    : "border border-border bg-surface text-foreground hover:opacity-85";

              return (
                <button
                  key={`${current}:${index}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleAnswer(index)}
                  className={`min-h-11 w-full wrap-break-word rounded-xl px-4 py-2.5 text-left text-base font-medium leading-snug transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${style}`}
                >
                  {isRight && <span aria-hidden="true">✓ </span>}
                  {isWrong && <span aria-hidden="true">✗ </span>}
                  {answer}
                </button>
              );
            })}
          </div>
          {solved ? (
            <p
              role="status"
              className="wrap-break-word text-sm leading-relaxed text-foreground"
            >
              <span className="font-bold">{en.stepRight}</span> {ask.because}
            </p>
          ) : (
            picked.length > 0 && (
              <p
                role="status"
                className="wrap-break-word text-sm font-semibold leading-relaxed text-foreground"
              >
                {en.stepWrong}
              </p>
            )
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {current > 0 && (
          <button
            type="button"
            onClick={() => goTo(current - 1)}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.stepBack}
          </button>
        )}
        {isLast ? (
          <a
            href={`#task-${n}`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.stepTask}
          </a>
        ) : (
          <button
            type="button"
            onClick={() => goTo(current + 1)}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.stepNext}
          </button>
        )}
      </div>
    </div>
  );
}
