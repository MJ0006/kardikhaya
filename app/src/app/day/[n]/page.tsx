import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChooseTopic, type IdeaCard } from "@/components/ChooseTopic";
import { FeedbackBox } from "@/components/FeedbackBox";
import { StartDay } from "@/components/StartDay";
import { SubmitForm } from "@/components/SubmitForm";
import { WriteLesson } from "@/components/WriteLesson";
import { ideaList, isAccepted } from "@/lib/days";
import type { Page } from "@/lib/pick";
import type { Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import type { Lesson, RecordHow } from "@/lib/prompts/lesson";
import { createClient, getUserId } from "@/lib/supabase/server";
import en from "@/messages/en.json";

const recordLabels: Record<RecordHow, string> = {
  camera: en.recordCamera,
  screen: en.recordScreen,
  hands: en.recordHands,
};

const feedbackHeadings: Record<Feedback["applied"], string> = {
  yes: en.feedbackYes,
  partly: en.feedbackPartly,
  no: en.feedbackNo,
  waiting: en.feedbackWaiting,
};

function parseDayNumber(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) ? num : null;
}

function toIdeaCard(idea: Topic): IdeaCard {
  return {
    title: idea.title,
    learn: idea.learn,
    why_you: idea.why_you,
    pillar: idea.pillar,
  };
}

async function DaySession({ params }: { params: Promise<{ n: string }> }) {
  const userId = await getUserId();
  if (!userId) {
    redirect("/");
  }

  const { n: rawN } = await params;
  const n = parseDayNumber(rawN);
  if (n === null) {
    redirect("/profile");
  }

  const supabase = await createClient();
  const [{ data: dayRows, error }, { data: profile, error: profileError }] =
    await Promise.all([
      supabase
        .from("days")
        .select(
          "day_number, ideas, topic, resources, lesson, submission, link, own_task, feedback",
        )
        .eq("user_id", userId)
        .order("day_number", { ascending: true }),
      supabase
        .from("profiles")
        .select("language")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
  if (error) throw error;
  if (profileError) throw profileError;

  const days = (dayRows ?? []) as {
    day_number: number;
    ideas: Topic[] | null;
    topic: Topic | null;
    resources: Page[] | null;
    lesson: Lesson | null;
    submission: string | null;
    link: string | null;
    own_task: string | null;
    feedback: Feedback | null;
  }[];
  const day = days.find((d) => d.day_number === n);
  if (!day) {
    redirect("/profile");
  }

  const dayLabel = en.dayTitle.replace("{n}", String(n));

  if (!day.topic) {
    const ideas = (day.ideas ?? []).map(toIdeaCard);
    const kept = ideaList(days.filter((d) => d.day_number !== n)).map(
      toIdeaCard,
    );

    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">
          {dayLabel}
        </p>
        <ChooseTopic n={n} ideas={ideas} kept={kept} />
      </div>
    );
  }

  if (!day.lesson) {
    return (
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">
            {dayLabel}
          </p>
          <h1 className="wrap-break-word text-2xl font-bold leading-snug tracking-tight text-foreground first-letter:uppercase sm:text-3xl">
            {day.topic.title}
          </h1>
        </div>
        <p className="text-base leading-relaxed text-foreground">
          {en.lessonMissing}
        </p>
        <WriteLesson n={n} title={day.topic.title} />
      </section>
    );
  }

  const links = day.resources ?? [];
  const { lesson, feedback } = day;
  const accepted = isAccepted(day);

  return (
    <div className="flex flex-col gap-4">
      {!accepted && lesson.language !== profile?.language && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <p className="text-base leading-relaxed text-foreground">
            {en.lessonOldLanguage}
          </p>
          <WriteLesson n={n} title={day.topic.title} />
        </section>
      )}
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">
            {dayLabel}
          </p>
          <h1 className="wrap-break-word text-2xl font-bold leading-snug tracking-tight text-foreground first-letter:uppercase sm:text-3xl">
            {day.topic.title}
          </h1>
        </div>
        <div className="flex flex-col gap-3">
          {lesson.paragraphs.map((paragraph, index) => (
            <p
              key={`${index}:${paragraph}`}
              className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase"
            >
              {paragraph}
            </p>
          ))}
        </div>
        {lesson.about_investing && (
          <p
            role="note"
            className="rounded-xl border border-border bg-background p-4 text-base font-semibold leading-relaxed text-foreground"
          >
            {en.investingNote}
          </p>
        )}
        {lesson.about_price && (
          <p role="note" className="text-base leading-relaxed text-muted">
            {en.priceNote}
          </p>
        )}
      </section>

      {links.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {en.lessonLinks}
          </h2>
          <ul className="flex flex-col gap-2">
            {links.map((link, index) => (
              <li key={`${index}:${link.url}`}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-11 flex-col justify-center rounded-xl border border-border bg-background px-4 py-2.5 transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span className="wrap-break-word text-base font-semibold text-foreground underline underline-offset-4">
                    {link.title.trim().length > 0 ? link.title : link.url}
                  </span>
                  <span className="wrap-break-word text-sm text-muted">
                    {link.url.split("/")[2]}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {en.taskTitle}
        </h2>
        <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
          {lesson.task}
        </p>
        <p className="text-sm font-semibold text-muted">
          {en.taskMinutes.replace("{n}", String(lesson.minutes))}
        </p>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
            {en.taskSteps}
          </h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-base leading-relaxed text-foreground">
            {lesson.steps.map((step, index) => (
              <li
                key={`${index}:${step}`}
                className="wrap-break-word first-letter:uppercase"
              >
                {step}
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
            {en.taskDone}
          </h3>
          <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
            {lesson.done_when}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {en.recordTitle}
          </h2>
          <p className="text-sm leading-relaxed text-muted">{en.recordHint}</p>
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-base leading-relaxed text-foreground">
          {lesson.record.map((item, index) => (
            <li key={`${index}:${item.how}:${item.what}`} className="wrap-break-word">
              <span className="font-semibold text-foreground">
                {recordLabels[item.how]}:
              </span>{" "}
              {item.what}
            </li>
          ))}
        </ul>
      </section>

      <FeedbackBox
        answered={
          feedback && feedback.applied !== "waiting" ? feedback.sent : null
        }
      >
        {feedback && (
          <>
            <h2
              id="feedback-title"
              className="text-xl font-bold leading-snug tracking-tight text-foreground"
            >
              {feedbackHeadings[feedback.applied]}
            </h2>

            {(feedback.applied === "yes" || feedback.applied === "partly") && (
              <>
                {feedback.worked && (
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                      {en.feedbackWorked}
                    </h3>
                    <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                      {feedback.worked}
                    </p>
                  </div>
                )}
                {feedback.fix && (
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                      {en.feedbackFix}
                    </h3>
                    <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                      {feedback.fix}
                    </p>
                  </div>
                )}
                {feedback.next_focus && (
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">
                      {en.feedbackNext}
                    </h3>
                    <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                      {feedback.next_focus}
                    </p>
                  </div>
                )}
              </>
            )}

            {feedback.applied === "no" &&
              (feedback.fix ? (
                <p className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase">
                  {feedback.fix}
                </p>
              ) : (
                feedback.unread && (
                  <p className="text-base leading-relaxed text-foreground">
                    {en.linkUnread}
                  </p>
                )
              ))}

            {feedback.unread && (feedback.worked || feedback.fix) && (
              <p className="text-sm leading-relaxed text-muted">
                {en.linkSkipped}
              </p>
            )}

            <details className="rounded-xl border border-border bg-background">
              <summary className="min-h-11 cursor-pointer px-4 py-2.5 text-sm font-semibold leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                {en.workSent}
              </summary>
              <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
                {day.own_task && (
                  <p className="wrap-break-word text-sm leading-relaxed text-muted">
                    {day.own_task}
                  </p>
                )}
                {day.submission && (
                  <p className="whitespace-pre-wrap wrap-break-word text-base leading-relaxed text-foreground">
                    {day.submission}
                  </p>
                )}
                {day.link && (
                  <a
                    href={day.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 max-w-full items-center break-all text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    {day.link}
                  </a>
                )}
              </div>
            </details>
          </>
        )}
      </FeedbackBox>

      {accepted ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {en.nextDayTitle}
            </h2>
            <p className="text-base leading-relaxed text-muted">
              {en.nextDayHint}
            </p>
          </div>
          <StartDay />
        </section>
      ) : (
        <SubmitForm userId={userId} n={n} seen={feedback?.sent ?? null} />
      )}
    </div>
  );
}

export default function DayPage({
  params,
}: {
  params: Promise<{ n: string }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10 sm:px-8 sm:py-16">
      <Link
        href="/profile"
        className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.backProfile}
      </Link>

      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="min-h-64 rounded-2xl border border-border bg-surface/50"
          />
        }
      >
        <DaySession params={params} />
      </Suspense>
    </main>
  );
}
