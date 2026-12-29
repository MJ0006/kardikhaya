import Link from "next/link";
import { Suspense } from "react";
import { Credits } from "@/components/Credits";
import { Progress } from "@/components/Progress";
import { SignInButton, SignOutButton } from "@/components/SignIn";
import { StartForm } from "@/components/StartForm";
import { basicsDone, type Answer } from "@/lib/interview";
import { htmlLang, type LanguageCode } from "@/lib/languages";
import type { BrandMap } from "@/lib/prompts/profile";
import { ROUNDS, roundNames, roundNumber, roundReached } from "@/lib/rounds";
import { creditsLeft } from "@/lib/spend";
import { planOf } from "@/lib/steps";
import { createClient, getUserId } from "@/lib/supabase/server";
import en from "@/messages/en.json";

const steps = [
  { title: en.homeStep1Title, body: en.homeStep1Body },
  { title: en.homeStep2Title, body: en.homeStep2Body },
  { title: en.homeStep3Title, body: en.homeStep3Body },
  { title: en.homeStep4Title, body: en.homeStep4Body },
  { title: en.homeStep5Title, body: en.homeStep5Body },
];

async function Account({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  const [userId, params] = await Promise.all([getUserId(), searchParams]);

  if (!userId) {
    const loginError = params.error === "login";
    return (
      <div className="flex min-h-28 flex-col items-start justify-center gap-3">
        {loginError && (
          <p role="alert" className="text-sm font-medium text-foreground">
            {en.errorLogin}
          </p>
        )}
        <SignInButton />
      </div>
    );
  }

  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("language, map")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;

  if (!profile) {
    return (
      <div className="flex min-h-28 flex-col gap-4 rounded-2xl border border-border bg-surface p-4">
        <StartForm />
        <div className="flex justify-start">
          <SignOutButton />
        </div>
      </div>
    );
  }

  const [
    left,
    { data: answers, error: answersError },
    { data: lastDay, error: dayError },
  ] = await Promise.all([
    creditsLeft(userId),
    supabase
      .from("answers")
      .select("round, answer, follows")
      .eq("user_id", userId),
    supabase
      .from("days")
      .select("day_number")
      .eq("user_id", userId)
      .order("day_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (answersError) throw answersError;
  if (dayError) throw dayError;

  const answerRows = (answers ?? []) as Pick<
    Answer,
    "round" | "answer" | "follows"
  >[];
  const ready = basicsDone(answerRows);
  const map = (profile.map ?? null) as BrandMap | null;
  const reached = roundReached(answerRows);
  const plan = map ? planOf(map) : [];
  const doneCount = plan.filter((item) => item.done).length;
  const nextStep = plan.find((item) => !item.done);

  return (
    <div className="flex min-h-28 flex-col gap-4 rounded-2xl border border-border bg-surface p-4">
      {map ? (
        <div
          lang={htmlLang(profile.language)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.mapNow}
            </h2>
            <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
              {map.point_a}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Progress
              label={en.planCount
                .replace("{n}", String(doneCount))
                .replace("{total}", String(plan.length))}
              done={doneCount}
              total={plan.length}
              now={doneCount < plan.length ? doneCount + 1 : undefined}
            />
            {nextStep ? (
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-bold text-muted">{en.planNext}</p>
                <p className="wrap-break-word text-lg font-semibold leading-snug text-foreground first-letter:uppercase">
                  {nextStep.step}
                </p>
              </div>
            ) : (
              <p className="wrap-break-word text-sm leading-relaxed text-muted first-letter:uppercase">
                {en.planAll}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.homeThen}
            </h2>
            <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
              {map.point_b}
            </p>
          </div>
        </div>
      ) : (
        <Progress
          label={roundNames[reached]}
          done={roundNumber[reached] - 1}
          total={ROUNDS}
          now={roundNumber[reached]}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={
            lastDay
              ? `/day/${lastDay.day_number}`
              : ready
                ? "/profile"
                : "/interview"
          }
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {lastDay
            ? en.openDay.replace("{n}", String(lastDay.day_number))
            : ready
              ? en.openProfile
              : en.homeNext}
        </Link>
        {lastDay && (
          <Link
            href="/profile"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.openProfile}
          </Link>
        )}
      </div>

      <div className="flex flex-col gap-4 border-t border-border pt-4">
        <Credits left={left} />
        <StartForm savedLanguage={profile.language as LanguageCode} />
        <div className="flex justify-start">
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between gap-10 px-5 py-10 sm:px-8 sm:py-16">
      <div className="flex flex-col gap-10">
        <header className="flex flex-col gap-3">
          <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            {en.appName}
          </h1>
          <p className="text-lg font-medium leading-snug text-foreground sm:text-xl">
            {en.appLine}
          </p>
          <p className="max-w-prose text-base leading-relaxed text-muted">
            {en.homeProblem}
          </p>
        </header>

        <Link
          href="/sample"
          className="inline-flex min-h-11 items-center self-start text-base font-semibold text-foreground underline underline-offset-4 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {en.sampleOpen}
        </Link>

        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="min-h-28 rounded-2xl border border-border bg-surface/50"
            />
          }
        >
          <Account searchParams={searchParams} />
        </Suspense>

        <section aria-labelledby="how-it-works" className="flex flex-col gap-4">
          <h2
            id="how-it-works"
            className="text-sm font-semibold uppercase tracking-wider text-muted"
          >
            {en.homeStepsHeading}
          </h2>
          <ol className="flex flex-col gap-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-4"
              >
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-foreground">
                    {step.title}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted sm:text-base">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className="max-w-prose text-sm leading-relaxed text-muted">
          {en.homePrivacy}
        </p>
      </div>

      <footer className="flex flex-col gap-2 border-t border-border pt-6">
        <p className="text-sm leading-relaxed text-muted">{en.homeStatus}</p>
        <Link
          href="/privacy"
          className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {en.privacyTitle}
        </Link>
      </footer>
    </main>
  );
}
