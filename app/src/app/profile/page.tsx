import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BuildProfile } from "@/components/BuildProfile";
import { EditProfile } from "@/components/EditProfile";
import { StartDay } from "@/components/StartDay";
import { ideaList, isAccepted, type Applied } from "@/lib/days";
import { basicsDone, next, type Answer } from "@/lib/interview";
import type { LanguageCode } from "@/lib/languages";
import type { Topic } from "@/lib/prompts/ideas";
import type { BrandMap, Profile } from "@/lib/prompts/profile";
import { roundNames } from "@/lib/rounds";
import { createClient, getUserId } from "@/lib/supabase/server";
import en from "@/messages/en.json";

const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth, follows";

function TextList({
  heading,
  items,
  quoted,
}: {
  heading: string;
  items: string[];
  quoted?: boolean;
}) {
  const clean = items.filter((item) => item.trim().length > 0);
  if (clean.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
        {heading}
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed text-foreground">
        {clean.map((item, index) => (
          <li key={`${index}:${item}`} className="wrap-break-word">
            {quoted ? `“${item}”` : item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DoneLinks({
  days,
}: {
  days: { day_number: number; topic: Pick<Topic, "title" | "pillar"> }[];
}) {
  if (days.length === 0) return null;

  return (
    <ul className="flex flex-col gap-1">
      {days.map((d) => (
        <li key={d.day_number}>
          <Link
            href={`/day/${d.day_number}`}
            className="inline-flex min-h-11 max-w-full items-center py-2 text-base font-semibold text-foreground underline underline-offset-4 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="min-w-0 wrap-break-word">
              {en.dayDone
                .replace("{n}", String(d.day_number))
                .replace("{title}", d.topic.title)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function ProfileSession() {
  const userId = await getUserId();
  if (!userId) {
    redirect("/");
  }

  const supabase = await createClient();
  const { data: row, error: profileError } = await supabase
    .from("profiles")
    .select("language, topics, profile, map, built_from, skill_edit, goal_edit")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!row) {
    redirect("/");
  }

  const { data: answerRows, error: answersError } = await supabase
    .from("answers")
    .select(ANSWER_COLUMNS)
    .eq("user_id", userId)
    .order("n", { ascending: true });
  if (answersError) throw answersError;

  const answers = (answerRows ?? []) as Answer[];
  if (!basicsDone(answers)) {
    redirect("/interview");
  }

  const { data: dayRows, error: daysError } = await supabase
    .from("days")
    .select("day_number, ideas, topic, feedback")
    .eq("user_id", userId)
    .order("day_number", { ascending: true });
  if (daysError) throw daysError;

  const days = (dayRows ?? []) as {
    day_number: number;
    ideas: Topic[] | null;
    topic: Pick<Topic, "title" | "pillar"> | null;
    feedback: { applied: Applied | "waiting" } | null;
  }[];
  const lastDay = days.at(-1) ?? null;
  const openDay = lastDay && !isAccepted(lastDay) ? lastDay : null;
  const keptIdeas = ideaList(days.filter((d) => d.topic !== null));
  const acceptedDays = days.filter(
    (d): d is typeof d & { topic: Pick<Topic, "title" | "pillar"> } =>
      d.topic !== null && isAccepted(d),
  );

  const language = row.language as LanguageCode;
  const topics = (row.topics ?? null) as string[] | null;
  const profile = (row.profile ?? null) as Profile | null;
  const map = (row.map ?? null) as BrandMap | null;
  const skillEdit = (row.skill_edit ?? null) as string | null;
  const goalEdit = (row.goal_edit ?? null) as string | null;
  const pillarNames = new Set(
    (map?.pillars ?? []).map((p) => p.name).filter(Boolean),
  );
  const otherDays = acceptedDays.filter(
    (d) => !d.topic.pillar || !pillarNames.has(d.topic.pillar),
  );

  const used = answers.filter((a) => a.answer !== null).length;
  const hasNew = profile === null || row.built_from < used;
  const nextRound =
    topics === null ? "depth" : (next(answers, topics)?.round ?? null);

  const projects = profile
    ? profile.projects.filter(
        (p) =>
          p.name.trim().length > 0 ||
          p.for_whom.trim().length > 0 ||
          p.experience.trim().length > 0,
      )
    : [];
  const currentSkill = profile ? (skillEdit ?? profile.skill_focus) : "";
  const currentGoal = profile ? (goalEdit ?? profile.goal) : "";

  return (
    <div className="flex flex-col gap-4">
      {hasNew && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <h1 className="wrap-break-word text-2xl font-bold leading-snug tracking-tight text-foreground sm:text-3xl">
            {profile ? en.profileUpdating : en.profileMaking}
          </h1>
          <BuildProfile key={`${language}:${used}`} />
        </section>
      )}

      {map !== null && !hasNew && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {en.todayTitle}
          </h2>
          {openDay !== null ? (
            <>
              <p className="text-base leading-relaxed text-foreground">
                {en.todayOpen}
              </p>
              <Link
                href={`/day/${openDay.day_number}`}
                className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {en.openDay.replace("{n}", String(openDay.day_number))}
              </Link>
            </>
          ) : (
            <>
              <p className="text-base leading-relaxed text-foreground">
                {en.todayHint}
              </p>
              <StartDay />
            </>
          )}
          {keptIdeas.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {en.keptTitle}
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed text-foreground">
                {keptIdeas.map((idea, index) => (
                  <li
                    key={`${index}:${idea.title}`}
                    className="wrap-break-word first-letter:uppercase"
                  >
                    {idea.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {map !== null && (
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5 [&_:is(h3,p,li)]:first-letter:uppercase">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {en.mapTitle}
          </h1>
          <p className="wrap-break-word text-xl font-semibold leading-snug text-foreground sm:text-2xl">
            {map.one_line}
          </p>

          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.mapWho}
            </h2>
            <p className="wrap-break-word text-base leading-relaxed text-foreground">
              {map.who_you_help}
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.mapNow}
            </h2>
            <p className="wrap-break-word text-base leading-relaxed text-foreground">
              {map.point_a}
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.mapThen}
            </h2>
            <p className="wrap-break-word text-base leading-relaxed text-foreground">
              {map.point_b}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.mapTopics}
            </h2>
            <div className="flex flex-col gap-3">
              {map.pillars.map((pillar, index) => (
                <div
                  key={`${index}:${pillar.name}`}
                  className="flex flex-col gap-1.5"
                >
                  <h3 className="wrap-break-word text-base font-semibold text-foreground">
                    {pillar.name}
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed text-muted">
                    {pillar.subtopics.map((subtopic, subIndex) => (
                      <li
                        key={`${subIndex}:${subtopic}`}
                        className="wrap-break-word"
                      >
                        {subtopic}
                      </li>
                    ))}
                  </ul>
                  <DoneLinks
                    days={acceptedDays.filter(
                      (d) =>
                        Boolean(pillar.name) && d.topic.pillar === pillar.name,
                    )}
                  />
                </div>
              ))}
              {otherDays.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-base font-semibold text-foreground">
                    {en.mapOther}
                  </h3>
                  <DoneLinks days={otherDays} />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              {en.mapSteps}
            </h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-base leading-relaxed text-foreground">
              {map.next_steps.map((step, index) => (
                <li key={`${index}:${step}`} className="wrap-break-word">
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {nextRound !== null && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold uppercase tracking-wider text-muted">
              {roundNames[nextRound]}
            </p>
            <p className="text-base leading-relaxed text-foreground">
              {en.goDeeper}
            </p>
          </div>
          <Link
            href="/interview"
            className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.continueInterview}
          </Link>
        </section>
      )}

      {profile !== null && (
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {en.profileTitle}
          </h2>

          {profile.summary.trim().length > 0 && (
            <p className="wrap-break-word text-base leading-relaxed text-foreground">
              {profile.summary}
            </p>
          )}

          {projects.length > 0 && (
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                {en.profileProjects}
              </h3>
              <div className="flex flex-col gap-3">
                {projects.map((project, index) => (
                  <div
                    key={`${index}:${project.name}`}
                    className="flex flex-col gap-1 rounded-xl border border-border bg-background p-4"
                  >
                    {project.name.trim().length > 0 && (
                      <h4 className="wrap-break-word text-base font-semibold text-foreground">
                        {project.name}
                      </h4>
                    )}
                    {project.for_whom.trim().length > 0 && (
                      <p className="wrap-break-word text-sm font-medium text-muted">
                        {en.projectFor.replace("{people}", project.for_whom)}
                      </p>
                    )}
                    {project.experience.trim().length > 0 && (
                      <p className="wrap-break-word text-base leading-relaxed text-foreground">
                        {project.experience}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <TextList heading={en.profileKnown} items={profile.known} />
          <TextList heading={en.profileGaps} items={profile.gaps} />
          <TextList heading={en.profileTried} items={profile.tried} />
          <TextList heading={en.profileInterests} items={profile.interests} />
          <TextList
            heading={en.profilePhrases}
            items={profile.phrases}
            quoted
          />

          {profile.facts && profile.facts.length > 0 && (
            <details className="rounded-xl border border-border bg-background">
              <summary className="min-h-11 cursor-pointer px-4 py-2.5 text-sm font-semibold leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                {en.profileFacts}
              </summary>
              <ul className="list-disc space-y-1 px-4 pb-4 pl-9 text-base leading-relaxed text-foreground">
                {profile.facts.map((fact, index) => (
                  <li
                    key={`${index}:${fact}`}
                    className="wrap-break-word first-letter:uppercase"
                  >
                    {fact}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {profile !== null && (
        <EditProfile
          key={JSON.stringify([currentSkill, currentGoal])}
          skill={currentSkill}
          goal={currentGoal}
        />
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10 sm:px-8 sm:py-16">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.backHome}
      </Link>

      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="min-h-64 rounded-2xl border border-border bg-surface/50"
          />
        }
      >
        <ProfileSession />
      </Suspense>
    </main>
  );
}
