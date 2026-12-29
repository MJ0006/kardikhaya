import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Interview } from "@/components/Interview";
import { openQuestion, type Answer } from "@/lib/interview";
import { htmlLang, type LanguageCode } from "@/lib/languages";
import { materialNames } from "@/lib/materials";
import { createClient, getUserId } from "@/lib/supabase/server";
import en from "@/messages/en.json";

const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth, follows";

async function InterviewSession() {
  const userId = await getUserId();
  if (!userId) {
    redirect("/");
  }

  const supabase = await createClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("language, topics")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) {
    redirect("/");
  }

  const { data: answers, error: answersError } = await supabase
    .from("answers")
    .select(ANSWER_COLUMNS)
    .eq("user_id", userId)
    .order("n", { ascending: true });
  if (answersError) throw answersError;

  const language = profile.language as LanguageCode;
  const topics = (profile.topics ?? null) as string[] | null;
  const initialQuestion = openQuestion(
    (answers ?? []) as Answer[],
    topics,
    language,
  );
  const initialKey =
    initialQuestion === "write" ? "write" : (initialQuestion?.n ?? "done");

  return (
    <div lang={htmlLang(language)}>
      <Interview
        key={`${userId}:${language}:${initialKey}`}
        userId={userId}
        initialQuestion={initialQuestion}
        materials={materialNames((answers ?? []) as Answer[])}
      />
    </div>
  );
}

export default function InterviewPage() {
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
        <InterviewSession />
      </Suspense>
    </main>
  );
}
