"use client";

import { useEffect, useRef, type ReactNode } from "react";

// New feedback stands above the form, out of sight on a phone. So the page goes there, and a screen reader reads it.
export function FeedbackBox({
  answered,
  children,
}: {
  // When the work was sent that has an answer now. null while there is none.
  answered: string | null;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const shown = useRef(answered);

  useEffect(() => {
    if (shown.current === answered) return;
    shown.current = answered;
    if (answered === null) return;
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "start" });
  }, [answered]);

  if (!children) return null;
  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby="feedback-title"
      className="flex scroll-mt-4 flex-col gap-4 rounded-2xl border border-border bg-surface p-5 outline-none"
    >
      {children}
    </section>
  );
}
