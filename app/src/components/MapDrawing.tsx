"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Dot, Graph } from "@/lib/graph";
import en from "@/messages/en.json";

const KIND_LABELS: Record<Dot["kind"], string> = {
  person: en.graphPerson,
  topic: en.graphTopic,
  subtopic: en.graphSubtopic,
  project: en.graphProject,
  day: en.graphDay,
  idea: en.graphIdea,
};

function firstGrapheme(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  const segment = new Intl.Segmenter(undefined, { granularity: "grapheme" })
    .segment(trimmed)
    [Symbol.iterator]()
    .next().value;
  return segment ? segment.segment.toLocaleUpperCase() : "";
}

function dotHeading(dot: Dot): string {
  const kind = KIND_LABELS[dot.kind];
  return dot.number !== undefined ? `${kind} ${dot.number}` : kind;
}

function DotShape({
  kind,
  name,
  number,
  small = false,
}: {
  kind: Dot["kind"];
  name?: string;
  number?: number;
  small?: boolean;
}) {
  switch (kind) {
    case "person":
      return (
        <span
          className={`flex items-center justify-center rounded-full bg-accent font-bold text-accent-foreground ${
            small ? "size-5" : "size-10 text-base"
          }`}
        >
          {small ? null : firstGrapheme(name ?? "")}
        </span>
      );
    case "topic":
      return (
        <span
          className={`flex items-center justify-center rounded-full bg-foreground font-bold text-background ${
            small ? "size-[17px]" : "size-[34px] text-sm"
          }`}
        >
          {small ? null : number}
        </span>
      );
    case "subtopic":
      return (
        <span
          className={`block rounded-full border-foreground bg-surface ${
            small ? "size-2 border" : "size-4 border-2"
          }`}
        />
      );
    case "project":
      return (
        <span
          className={`block rounded-sm bg-foreground ${
            small ? "size-3" : "size-6"
          }`}
        />
      );
    case "day":
      return (
        <span
          className={`flex items-center justify-center bg-accent font-bold text-accent-foreground ${
            small ? "size-[15px] rounded-sm" : "size-[30px] rounded-md text-sm"
          }`}
        >
          {small ? null : number}
        </span>
      );
    case "idea":
      return (
        <span
          className={`block rounded-full border-dashed border-muted ${
            small ? "size-2 border" : "size-4 border-2"
          }`}
        />
      );
  }
}

export function MapDrawing({
  graph,
  heading,
  more,
}: {
  graph: Graph;
  heading: "h2" | "h3";
  more?: number;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [tabStop, setTabStop] = useState(0);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Next.js looks for the anchor before this page is there, so the link from a day would end at the top.
  useEffect(() => {
    if (window.location.hash === "#profile-map") {
      document.getElementById("profile-map")?.scrollIntoView();
    }
  }, []);

  const Heading = heading;
  const dotCount = graph.dots.length;
  const activeSelected =
    selected !== null && selected < dotCount ? selected : null;
  const activeStop = tabStop < dotCount ? tabStop : 0;

  const connected = new Set<number>();
  const linkedDots: Dot[] = [];
  if (activeSelected !== null) {
    connected.add(activeSelected);
    for (const [a, b] of graph.lines) {
      if (a === activeSelected) {
        connected.add(b);
        linkedDots.push(graph.dots[b]);
      } else if (b === activeSelected) {
        connected.add(a);
        linkedDots.push(graph.dots[a]);
      }
    }
  }

  const selectedDot = activeSelected !== null ? graph.dots[activeSelected] : null;
  const presentKinds = (Object.keys(KIND_LABELS) as Dot["kind"][]).filter(
    (kind) => graph.dots.some((dot) => dot.kind === kind),
  );

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (dotCount === 0) return;
    let delta = 0;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") delta = 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") delta = -1;
    if (delta === 0) return;
    event.preventDefault();
    const next = (index + delta + dotCount) % dotCount;
    setTabStop(next);
    buttonRefs.current[next]?.focus();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.graphTitle}
        </Heading>
        <p className="text-sm leading-relaxed text-muted">{en.graphHint}</p>
      </div>

      <div
        role="group"
        aria-label={en.graphTitle}
        className="relative mx-auto w-full max-w-[480px]"
        style={{ aspectRatio: `${graph.width} / ${graph.height}` }}
      >
        <svg
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
        >
          {graph.lines.map(([a, b], index) => {
            const from = graph.dots[a];
            const to = graph.dots[b];
            const active =
              activeSelected !== null &&
              (a === activeSelected || b === activeSelected);
            const opacity =
              activeSelected === null ? 0.45 : active ? 1 : 0.25;
            return (
              <line
                key={index}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={active ? "var(--foreground)" : "var(--muted)"}
                strokeWidth={active ? 2.5 : 1.25}
                opacity={opacity}
                className="transition-opacity duration-150"
              />
            );
          })}
        </svg>

        {graph.dots.map((dot, index) => {
          const isChosen = activeSelected === index;
          const faded = activeSelected !== null && !connected.has(index);
          return (
            <button
              key={`${index}:${dot.kind}:${dot.name}`}
              ref={(node) => {
                buttonRefs.current[index] = node;
              }}
              type="button"
              tabIndex={index === activeStop ? 0 : -1}
              aria-pressed={isChosen}
              aria-label={`${dotHeading(dot)}: ${dot.name}`}
              onClick={() => {
                setTabStop(index);
                setSelected((prev) => (prev === index ? null : index));
              }}
              onKeyDown={(event) => handleKeyDown(event, index)}
              style={{
                left: `${(dot.x / graph.width) * 100}%`,
                top: `${(dot.y / graph.height) * 100}%`,
              }}
              className={`absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                faded ? "opacity-25" : "opacity-100"
              } ${isChosen ? "z-10 ring-3 ring-foreground" : ""}`}
            >
              <DotShape kind={dot.kind} name={dot.name} number={dot.number} />
            </button>
          );
        })}
      </div>

      <ul
        aria-hidden="true"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted"
      >
        {presentKinds.map((kind) => (
          <li key={kind} className="inline-flex items-center gap-1.5">
            <DotShape kind={kind} small />
            <span>{KIND_LABELS[kind]}</span>
          </li>
        ))}
      </ul>

      {more !== undefined && (
        <p className="text-sm leading-relaxed text-muted">
          {en.graphIdeas.replace("{n}", String(more))}
        </p>
      )}

      <div role="status">
        {selectedDot && (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {dotHeading(selectedDot)}
              </p>
              <p className="wrap-break-word text-base font-bold leading-snug text-foreground first-letter:uppercase">
                {selectedDot.name}
              </p>
            </div>
            {linkedDots.length > 0 && (
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-muted">
                  {en.graphLinked}
                </p>
                <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-foreground">
                  {linkedDots.map((other, idx) => (
                    <li
                      key={`${idx}:${other.kind}:${other.name}`}
                      className="wrap-break-word"
                    >
                      {`${KIND_LABELS[other.kind]}: ${other.name}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {selectedDot.kind !== "person" &&
              (selectedDot.href.startsWith("/") ? (
                <Link
                  href={selectedDot.href}
                  className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {selectedDot.kind === "day" && selectedDot.number !== undefined
                    ? en.openDay.replace("{n}", String(selectedDot.number))
                    : en.graphShow}
                </Link>
              ) : (
                <a
                  href={selectedDot.href}
                  className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {en.graphShow}
                </a>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
