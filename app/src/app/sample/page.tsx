import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FeedbackView } from "@/components/FeedbackView";
import { LessonView } from "@/components/LessonView";
import { MapView } from "@/components/MapView";
import { PostsView } from "@/components/PostsView";
import { ScriptReader } from "@/components/ScriptReader";
import { graphOf } from "@/lib/graph";
import type { Posts, Video } from "@/lib/prompts/content";
import type { Feedback } from "@/lib/prompts/feedback";
import type { Lesson } from "@/lib/prompts/lesson";
import type { BrandMap } from "@/lib/prompts/profile";
import sample from "@/lib/sample.json";
import en from "@/messages/en.json";

export const metadata: Metadata = {
  title: `${en.sampleTitle} - ${en.appName}`,
};

export default function SamplePage() {
  const map = sample.map as BrandMap;
  const lesson = sample.day.lesson as Lesson;
  const feedback = sample.day.feedback as Feedback;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10 sm:px-8 sm:py-16">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.backHome}
      </Link>

      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {en.sampleTitle}
          </h1>
          <p className="text-base leading-relaxed text-muted">{en.sampleNote}</p>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {en.sampleSaid}
          </h2>
          <div className="flex flex-col gap-3">
            {sample.answers.map((item) => (
              <div key={item.question} className="flex flex-col gap-1">
                <p className="text-sm leading-relaxed text-muted">
                  {item.question}
                </p>
                <p className="wrap-break-word text-base leading-relaxed text-foreground">
                  {`“${item.answer}”`}
                </p>
              </div>
            ))}
          </div>
        </section>

        <MapView
          map={map}
          page="sample"
          heading="h2"
          graph={graphOf(
            map,
            "Meena",
            [],
            [{ day_number: 1, topic: sample.day.topic }],
            sample.next,
            { page: "sample", dayHref: () => "#sample-day" },
          )}
        />

        <div id="sample-day" className="scroll-mt-4">
          <LessonView
            n={1}
            title={sample.day.topic.title}
            lesson={lesson}
            links={sample.day.resources}
            files={[
              "/sample/lesson-1.mp3",
              "/sample/lesson-2.mp3",
              "/sample/lesson-3.mp3",
            ]}
            heading="h2"
          />
        </div>

        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {en.sampleSent}
          </h2>
          <Image
            src="/sample/price.jpg"
            alt={en.samplePhoto}
            width={1280}
            height={860}
            className="h-auto w-full rounded-xl border border-border"
          />
          <p className="wrap-break-word text-base leading-relaxed text-foreground">
            {sample.day.submission}
          </p>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <FeedbackView feedback={feedback} />
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <PostsView
            posts={sample.day.posts as Posts}
            day={en.dayTitle.replace("{n}", "1")}
            title={en.samplePosts}
            heading="h2"
          />
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
          <ScriptReader
            video={sample.day.video as Video}
            title={en.sampleVideo}
            heading="h2"
          />
        </section>

        <section
          id="sample-ideas"
          className="scroll-mt-4 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5"
        >
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {en.sampleNext}
          </h2>
          <ul className="list-disc space-y-1.5 pl-5 text-base leading-relaxed text-foreground">
            {sample.next.map((item) => (
              <li
                key={item.title}
                className="wrap-break-word first-letter:uppercase"
              >
                {item.title}
              </li>
            ))}
          </ul>
        </section>

        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {en.sampleStart}
        </Link>
      </div>
    </main>
  );
}
