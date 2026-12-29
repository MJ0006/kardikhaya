"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

// Marked first and taken out together: each time, the map is drawn again.
export function FactList({
  facts,
  sources,
  canChange,
}: {
  facts: string[];
  sources: Record<string, string>;
  canChange: boolean;
}) {
  const router = useRouter();
  const [marked, setMarked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const wrong = facts.filter((fact) => marked.includes(fact));

  function toggle(fact: string) {
    setDone(false);
    setMarked(wrong.includes(fact) ? wrong.filter((f) => f !== fact) : [...wrong, fact]);
  }

  return (
    <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
      {canChange && <p className="text-sm leading-relaxed text-muted">{en.factsHint}</p>}
      <ul className="flex flex-col">
        {facts.map((fact) => {
          const isWrong = wrong.includes(fact);
          const label = isWrong ? en.factKeep : en.factWrong;
          const source = Object.hasOwn(sources, fact) ? sources[fact] : undefined;
          return (
            <li
              key={fact}
              className="flex items-center justify-between gap-3 border-t border-border py-2 first:border-t-0"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span
                  className={`wrap-break-word text-base leading-relaxed first-letter:uppercase ${isWrong ? "text-muted line-through" : "text-foreground"}`}
                >
                  {fact}
                </span>
                {source && (
                  <span className="text-sm text-muted wrap-anywhere">
                    {en.factFrom.replace("{source}", () => source)}
                  </span>
                )}
              </div>
              {canChange && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`${label}: ${fact}`}
                  onClick={() => toggle(fact)}
                  className="inline-flex min-h-11 w-20 shrink-0 items-center justify-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
                >
                  {label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {canChange && wrong.length > 0 && (
        <div className="sticky bottom-0 border-t border-border bg-background py-3">
          <ActionButton
            label={en.factsTakeOut}
            url="/api/profile/facts"
            body={{ wrong }}
            disabled={busy || wrong.length === facts.length}
            errors={{ wrong_state: en.factsChanged, bad_input: en.factsNone }}
            onStart={() => setBusy(true)}
            // Together with the new list, or "taken out" stands above the old one for a second.
            onDone={() =>
              startTransition(() => {
                router.refresh();
                setBusy(false);
                setMarked([]);
                setDone(true);
              })
            }
            onError={() => {
              setBusy(false);
              router.refresh();
            }}
          />
        </div>
      )}
      <p role="status" className={done ? "text-sm font-medium text-foreground" : "sr-only"}>
        {done ? en.factsGone : ""}
      </p>
    </div>
  );
}
