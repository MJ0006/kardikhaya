import { HearLesson } from "@/components/HearLesson";
import { capitals } from "@/lib/languages";
import type { Page } from "@/lib/pick";
import type { Lesson, RecordHow } from "@/lib/prompts/lesson";
import en from "@/messages/en.json";

const recordLabels: Record<RecordHow, string> = {
  camera: en.recordCamera,
  screen: en.recordScreen,
  hands: en.recordHands,
};

export function LessonView({
  n,
  title,
  lesson,
  links,
  files,
  heading = "h1",
}: {
  n: number;
  title: string;
  lesson: Lesson;
  links: Page[];
  files?: string[];
  heading?: "h1" | "h2";
}) {
  const Heading = heading;
  const dayLabel = en.dayTitle.replace("{n}", String(n));

  return (
    <>
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">
            {dayLabel}
          </p>
          <Heading className="wrap-break-word text-2xl font-bold leading-snug tracking-tight text-foreground first-letter:uppercase sm:text-3xl">
            {title}
          </Heading>
        </div>
        {files ? (
          <HearLesson key={lesson.paragraphs[0]} files={files} />
        ) : (
          <HearLesson key={lesson.paragraphs[0]} n={n} />
        )}
        <div className="flex flex-col gap-3">
          {lesson.paragraphs.map((paragraph, index) => (
            <p
              key={`${index}:${paragraph}`}
              className="wrap-break-word text-base leading-relaxed text-foreground first-letter:uppercase"
            >
              {capitals(paragraph)}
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
            <li
              key={`${index}:${item.how}:${item.what}`}
              className="wrap-break-word"
            >
              <span className="font-semibold text-foreground">
                {recordLabels[item.how]}:
              </span>{" "}
              {item.what}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
