import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChooseTopic, type IdeaCard } from "@/components/ChooseTopic";
import { Coach } from "@/components/Coach";
import { FeedbackBox } from "@/components/FeedbackBox";
import { FeedbackView } from "@/components/FeedbackView";
import { LessonView } from "@/components/LessonView";
import { LongVideoView } from "@/components/LongVideoView";
import { MakeContent } from "@/components/MakeContent";
import { MakeLongVideo } from "@/components/MakeLongVideo";
import { PhoneCoach } from "@/components/PhoneCoach";
import { PostsView } from "@/components/PostsView";
import { Progress } from "@/components/Progress";
import { ScriptReader } from "@/components/ScriptReader";
import { StartDay } from "@/components/StartDay";
import { SubmitForm } from "@/components/SubmitForm";
import { VoiceOver } from "@/components/VoiceOver";
import { WriteLesson } from "@/components/WriteLesson";
import { type Checkin, coachFacts, hasCoach, talkerOf } from "@/lib/coach";
import { STAGES, dayStage, hasOldFacts, ideaList, isAccepted } from "@/lib/days";
import { fileLinks } from "@/lib/file-links";
import type { SentFile } from "@/lib/file-types";
import { htmlLang, languages } from "@/lib/languages";
import { chaptersOf, descriptionOf } from "@/lib/long-video";
import { hasPhoneCoach, phoneOf } from "@/lib/phone";
import type { Page } from "@/lib/pick";
import type { Posts, Video } from "@/lib/prompts/content";
import type { Feedback } from "@/lib/prompts/feedback";
import type { Topic } from "@/lib/prompts/ideas";
import type { Lesson } from "@/lib/prompts/lesson";
import { chapterPlan, type LongVideo } from "@/lib/prompts/long-video";
import type { Marks } from "@/lib/prompts/profile";
import { createClient, getUserId } from "@/lib/supabase/server";
import en from "@/messages/en.json";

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
          "day_number, ideas, topic, resources, lesson, submission, link, files, own_task, feedback, posts, video, long_video, checkin",
        )
        .eq("user_id", userId)
        .order("day_number", { ascending: true }),
      supabase
        .from("profiles")
        .select(
          "language, phone, call_daily, removed:profile->removed, marks:map->marks",
        )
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
    files: SentFile[] | null;
    own_task: string | null;
    feedback: Feedback | null;
    posts: Posts | null;
    video: Video | null;
    long_video: LongVideo | null;
    checkin: Checkin | null;
  }[];
  const day = days.find((d) => d.day_number === n);
  if (!day) {
    redirect("/profile");
  }

  const dayLabel = en.dayTitle.replace("{n}", String(n));
  const languageCode = day.lesson?.language ?? profile?.language;
  const lang = languageCode && htmlLang(languageCode);
  const stageNames = [
    en.stageChoose,
    en.stageLearn,
    en.stageFeedback,
    en.stageShare,
  ];
  const stage = dayStage(day);
  const stageBox = (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <Progress
        label={
          stage > STAGES
            ? en.stageAll
            : en.stageNow.replace("{name}", stageNames[stage - 1])
        }
        done={stage > STAGES ? STAGES : stage - 1}
        total={STAGES}
        now={stage > STAGES ? undefined : stage}
        names={stageNames}
      />
    </section>
  );

  if (!day.topic) {
    const ideas = (day.ideas ?? []).map(toIdeaCard);
    const kept = ideaList(days.filter((d) => d.day_number !== n)).map(
      toIdeaCard,
    );

    return (
      <div lang={lang} className="flex flex-col gap-4">
        {stageBox}
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">
          {dayLabel}
        </p>
        <ChooseTopic n={n} ideas={ideas} kept={kept} />
      </div>
    );
  }

  if (!day.lesson) {
    return (
      <div lang={lang} className="flex flex-col gap-4">
        {stageBox}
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
      </div>
    );
  }

  const links = day.resources ?? [];
  const { lesson, feedback } = day;
  const accepted = isAccepted(day);
  const oldFacts = hasOldFacts(lesson, profile?.removed as string[] | null);
  const sentFiles = feedback ? await fileLinks(day.files ?? []) : [];
  const marks = (profile?.marks ?? null) as Marks | null;
  const markedSteps = accepted
    ? (marks?.done.filter((item) => item.day === n) ?? [])
    : [];
  const canTalk = !accepted && hasCoach();
  const learned = day.checkin?.learned ?? null;
  const coachLanguage =
    languages.find((entry) => entry.code === languageCode)?.english ??
    "English";
  const longChapters =
    accepted && day.long_video ? chaptersOf(day.long_video) : [];
  const longDescription =
    accepted && day.long_video
      ? descriptionOf(day.long_video, lesson, links)
      : "";
  const longMade = day.long_video?.made ?? 0;
  const longTotal = chapterPlan(lesson).length + 1;

  return (
    <div lang={lang} className="flex flex-col gap-4">
      {stageBox}
      {!accepted && (oldFacts || lesson.language !== profile?.language) && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <p className="text-base leading-relaxed text-foreground">
            {oldFacts ? en.lessonOldFacts : en.lessonOldLanguage}
          </p>
          {/* Whoever has handed in work decides alone whether the task may change. */}
          <WriteLesson n={n} title={day.topic.title} auto={oldFacts && !feedback} />
        </section>
      )}
      <LessonView n={n} title={day.topic.title} lesson={lesson} links={links} />

      {(canTalk || Boolean(learned)) && (
        <Coach
          n={n}
          talker={talkerOf(userId, n)}
          language={coachLanguage}
          facts={coachFacts(day.topic, lesson)}
          learned={learned}
          canTalk={canTalk}
        />
      )}

      {!accepted && profile && hasPhoneCoach() && (
        <PhoneCoach phone={phoneOf(profile)} canCall place="day" />
      )}

      <FeedbackBox
        answered={
          feedback && feedback.applied !== "waiting" ? feedback.sent : null
        }
      >
        {feedback && (
          <>
            <FeedbackView feedback={feedback} />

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
                {sentFiles.length > 0 && (
                  <ul className="flex flex-wrap gap-3">
                    {sentFiles.map((file, index) => (
                      <li key={`${index}:${file.name}`} className="max-w-full">
                        {file.url === null ? (
                          <span className="inline-flex min-h-11 max-w-full items-center wrap-break-word text-base text-muted">
                            {file.name}
                          </span>
                        ) : (
                          <a
                            href={file.url}
                            target="_blank"
                            rel="noreferrer"
                            className={
                              file.photo
                                ? "inline-flex min-h-11 min-w-11 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                                : "inline-flex min-h-11 max-w-full items-center text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            }
                          >
                            {file.photo ? (
                              <Image
                                src={file.url}
                                alt={en.photoSent.replace("{name}", file.name)}
                                width={96}
                                height={96}
                                unoptimized
                                className="size-24 rounded-lg border border-border object-cover"
                              />
                            ) : (
                              <span className="min-w-0 wrap-break-word">
                                {file.name}
                              </span>
                            )}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          </>
        )}
      </FeedbackBox>

      {markedSteps.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
          <p className="text-base font-semibold leading-snug text-foreground">
            {en.dayMarked}
          </p>
          <ul className="space-y-1.5 text-base leading-relaxed text-foreground">
            {markedSteps.map((item) => (
              <li key={item.step} className="flex gap-2">
                <span aria-hidden="true">✓</span>
                <span className="min-w-0 wrap-break-word first-letter:uppercase">
                  {item.step}
                </span>
              </li>
            ))}
          </ul>
          <Link
            href="/profile#profile-map"
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.dayPlan}
          </Link>
        </section>
      )}

      {accepted && (
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {en.contentTitle}
            </h2>
            <p className="text-base leading-relaxed text-muted">
              {en.contentHint}
            </p>
          </div>
          {day.posts ? (
            <PostsView
              posts={day.posts}
              day={dayLabel}
              title={en.postsTitle}
            />
          ) : (
            <MakeContent n={n} kind="posts" />
          )}
          <div className="flex flex-col gap-3 border-t border-border pt-5">
            {day.video ? (
              <ScriptReader n={n} video={day.video} title={en.videoTitle} />
            ) : (
              <MakeContent n={n} kind="video" />
            )}
          </div>
          <div className="flex flex-col gap-4 border-t border-border pt-5">
            {longChapters.length > 0 && (
              <LongVideoView
                chapters={longChapters}
                frame={day.long_video?.frame}
                description={longDescription}
                day={dayLabel}
              />
            )}
            {longMade < longTotal && (
              <MakeLongVideo n={n} made={longMade} total={longTotal} />
            )}
          </div>
          {(day.video || longChapters.length > 0) && (
            <div className="flex flex-col gap-3 border-t border-border pt-5">
              <VoiceOver
                n={n}
                script={Boolean(day.video)}
                chapters={longChapters.map(({ index, title }) => ({
                  index,
                  title,
                }))}
              />
            </div>
          )}
        </section>
      )}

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
