"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PostError, errorMessages, post } from "@/lib/post";
import type { PlanStep } from "@/lib/steps";
import en from "@/messages/en.json";

export function PlanSteps({
  plan,
  canMark,
}: {
  plan: PlanStep[];
  canMark: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [posting, setPosting] = useState(false);
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const [error, setError] = useState<{ step: string; code: string } | null>(
    null,
  );
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const wasBusyRef = useRef(false);

  const busy = posting || isPending;
  const firstOpen = plan.findIndex((item) => !item.done);
  const allDone = plan.length > 0 && firstOpen === -1;

  // Disabling a focused button blurs it in browsers; restore focus once the refresh settles.
  useEffect(() => {
    if (
      wasBusyRef.current &&
      !busy &&
      activeStep !== null &&
      document.activeElement === document.body
    ) {
      buttonRefs.current.get(activeStep)?.focus();
    }
    wasBusyRef.current = busy;
  }, [busy, activeStep]);

  async function toggle(item: PlanStep) {
    if (busy) return;
    setError(null);
    setActiveStep(item.step);
    setPosting(true);
    try {
      await post("/api/profile/step", { step: item.step, done: !item.done });
    } catch (err) {
      setError({
        step: item.step,
        code: err instanceof PostError ? err.code : "failed",
      });
    } finally {
      startTransition(() => {
        router.refresh();
        setPosting(false);
      });
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {canMark && (
        <p className="text-sm leading-relaxed text-muted">{en.planHint}</p>
      )}
      <ol className="flex flex-col gap-3">
        {plan.map((item, index) => {
          const isThisBusy = busy && activeStep === item.step;
          const label = item.done ? en.planUndo : en.planMark;
          const buttonText = isThisBusy ? en.actionRunning : label;

          return (
            <li key={item.step} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  item.done
                    ? "bg-accent text-accent-foreground"
                    : "border border-border bg-background text-foreground"
                }`}
              >
                {item.done ? "✓" : index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <p className="w-full wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                  {item.step}
                </p>
                {item.done ? (
                  <p className="wrap-break-word text-sm text-muted">
                    {`${en.planDone}. ${
                      item.day !== undefined
                        ? en.planFromDay.replace("{n}", String(item.day))
                        : en.planFromYou
                    }`}
                  </p>
                ) : (
                  index === firstOpen && (
                    <p className="text-sm font-bold text-foreground">
                      {en.planNext}
                    </p>
                  )
                )}
                {canMark && (
                  <button
                    ref={(node) => {
                      if (node) buttonRefs.current.set(item.step, node);
                      else buttonRefs.current.delete(item.step);
                    }}
                    type="button"
                    disabled={busy}
                    aria-busy={isThisBusy || undefined}
                    aria-label={`${buttonText}: ${item.step}`}
                    onClick={() => void toggle(item)}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
                  >
                    {buttonText}
                  </button>
                )}
                {error?.step === item.step && (
                  <p
                    role="alert"
                    className="wrap-break-word text-sm font-medium text-foreground"
                  >
                    {errorMessages[error.code] ?? en.errorFailed}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {allDone && (
        <p className="wrap-break-word text-sm leading-relaxed text-muted">
          {en.planAll}
        </p>
      )}
    </div>
  );
}
