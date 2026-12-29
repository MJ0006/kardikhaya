"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { ActionButton } from "@/components/ActionButton";
import { Materials } from "@/components/Materials";
import { Progress } from "@/components/Progress";
import { VoiceInput } from "@/components/VoiceInput";
import { useDraft } from "@/lib/draft";
import type { Question } from "@/lib/interview";
import { capitals } from "@/lib/languages";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import { ROUNDS, roundNames, roundNumber } from "@/lib/rounds";
import en from "@/messages/en.json";

const MAX_ANSWER = 100_000;

type InterviewStep = Question | "write" | null;
type InterviewReply =
  | { done: true }
  | (Question & { heard?: string; weak_points?: string[] });

export function Interview({
  userId,
  initialQuestion,
  materials,
}: {
  userId: string;
  initialQuestion: InterviewStep;
  materials: string[];
}) {
  const router = useRouter();
  const [question, setQuestion] = useState<InterviewStep>(initialQuestion);
  const [names, setNames] = useState<string[]>(materials);
  const [alreadyAnswered, setAlreadyAnswered] = useState(false);
  const [earlier, setEarlier] = useState<string>();
  const [heard, setHeard] = useState<string | null>(null);
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakError, setSpeakError] = useState<string | null>(null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusNextRef = useRef(false);
  // One Audio element for the whole page so phones keep allowing playback on later questions.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<number, string>>(new Map());
  const activeAudioNRef = useRef<number | null>(null);
  const autoPlayRef = useRef(false);
  const lastAutoPlayedNRef = useRef<number | null>(null);
  const speakingForRef = useRef<number | null>(null);

  const stepKey =
    question === "write" ? "write" : (question?.n ?? "done");
  const draftKey = `draft:${userId}:answer:${stepKey}`;
  const [text, setText] = useDraft(draftKey);

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      // iPhones refuse sound that arrives later, unless play() was called during the tap.
      audioRef.current.play().catch(() => {});
    }
    return audioRef.current;
  }, []);

  const stopSound = useCallback(() => {
    speakingForRef.current = null;
    setSpeaking(false);
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }, []);

  const playQuestion = useCallback(
    async (n: number, auto: boolean) => {
      const audio = getAudio();
      const cached = audioCacheRef.current.get(n);
      if (cached) {
        speakingForRef.current = n;
        setSpeakError(null);
        setSpeaking(false);
        if (activeAudioNRef.current !== n) {
          audio.src = cached;
          activeAudioNRef.current = n;
        }
        audio.currentTime = 0;
        await audio.play().catch(() => {});
        return;
      }

      speakingForRef.current = n;
      if (!auto) {
        setSpeakError(null);
      }
      setSpeaking(true);

      try {
        const reply = await post<{ audio?: unknown }>("/api/speak", { n });
        if (typeof reply.audio !== "string" || reply.audio.length === 0) {
          throw new PostError("failed");
        }
        const src = `data:audio/mpeg;base64,${reply.audio}`;
        audioCacheRef.current.set(n, src);
        if (speakingForRef.current !== n) {
          return;
        }
        audio.src = src;
        activeAudioNRef.current = n;
        audio.currentTime = 0;
        await audio.play().catch(() => {});
      } catch (err) {
        if (!auto && speakingForRef.current === n) {
          setSpeakError(err instanceof PostError ? err.code : "failed");
        }
      } finally {
        if (speakingForRef.current === n) {
          setSpeaking(false);
        }
      }
    },
    [getAudio],
  );

  // Stop playback when leaving the page or when Next.js hides this route with Activity.
  useLayoutEffect(() => {
    return () => {
      stopSound();
    };
  }, [stopSound]);

  useEffect(() => {
    if (focusNextRef.current) {
      focusNextRef.current = false;
      headingRef.current?.focus();
    }
    if (
      autoPlayRef.current &&
      question !== null &&
      question !== "write" &&
      lastAutoPlayedNRef.current !== question.n
    ) {
      lastAutoPlayedNRef.current = question.n;
      void playQuestion(question.n, true);
    }
  }, [question, playQuestion]);

  const handleBusy = useCallback(
    (nextBusy: boolean) => {
      setBusy(nextBusy);
      if (nextBusy) {
        stopSound();
      }
    },
    [stopSound],
  );

  function stopOnButtonClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest("button")) {
      stopSound();
    }
  }

  function handleReply(reply: unknown) {
    stopSound();
    setText("");
    setEarlier(undefined);
    setSpeakError(null);
    focusNextRef.current = true;

    const data = reply as InterviewReply;
    if ("done" in data && data.done) {
      setHeard(null);
      setWeakPoints([]);
      setQuestion(null);
      return;
    }

    const nextQuestion = data as Question & {
      heard?: string;
      weak_points?: string[];
    };
    if (typeof nextQuestion.heard === "string") {
      setHeard(nextQuestion.heard);
      setWeakPoints(
        Array.isArray(nextQuestion.weak_points) ? nextQuestion.weak_points : [],
      );
    } else {
      setHeard(null);
      setWeakPoints([]);
    }
    setQuestion({
      n: nextQuestion.n,
      round: nextQuestion.round,
      topic: nextQuestion.topic,
      level: nextQuestion.level,
      question: nextQuestion.question,
      follows: nextQuestion.follows,
    });
  }

  if (question === null) {
    return (
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight text-foreground outline-none sm:text-3xl"
          >
            {en.interviewDone}
          </h1>
          <Link
            href="/profile"
            className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.seeProfile}
          </Link>
        </section>
        <Materials names={names} onNames={setNames} />
      </div>
    );
  }

  if (question === "write") {
    return (
      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-bold leading-snug tracking-tight text-foreground outline-none sm:text-3xl"
        >
          {en.questionMissing}
        </h1>
        <ActionButton
          label={en.goOn}
          url="/api/interview"
          body={{}}
          onDone={handleReply}
        />
      </section>
    );
  }

  const trimmedLength = text.trim().length;
  const empty = trimmedLength === 0;
  const tooLong = trimmedLength > MAX_ANSWER;
  const canSkip = !(question.round === "basics" && question.follows === null);
  const speakBlocked = speakError !== null && blockedCodes.has(speakError);

  return (
    <div className="flex flex-col gap-4">
      {heard !== null && (
        <section
          aria-labelledby="heard-title"
          className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-5"
        >
          <h2
            id="heard-title"
            className="text-sm font-semibold uppercase tracking-wider text-muted"
          >
            {en.heardTitle}
          </h2>
          <p className="text-base leading-relaxed text-foreground">{heard}</p>
          {weakPoints.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted sm:text-base">
              {weakPoints.map((point, index) => (
                <li key={`${index}:${point}`}>{point}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-2">
          <Progress
            label={roundNames[question.round]}
            done={roundNumber[question.round] - 1}
            total={ROUNDS}
            now={roundNumber[question.round]}
          />
          {question.follows !== null && (
            <p className="text-sm font-medium text-muted">{en.followUp}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold leading-snug tracking-tight text-foreground outline-none sm:text-3xl"
          >
            {capitals(question.question)}
          </h1>
          {question.round === "basics" && (
            <p className="text-sm leading-relaxed text-muted">{en.answerTip}</p>
          )}
        </div>

        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            onClick={() => {
              autoPlayRef.current = true;
              lastAutoPlayedNRef.current = question.n;
              void playQuestion(question.n, false);
            }}
            disabled={speaking || speakBlocked || busy}
            aria-busy={speaking || undefined}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {speaking ? en.actionRunning : en.hear}
          </button>
          {speakError !== null && (
            <p role="alert" className="text-sm font-medium text-foreground">
              {errorMessages[speakError] ?? en.errorFailed}
            </p>
          )}
        </div>

        <div onClickCapture={stopOnButtonClick}>
          <VoiceInput
            key={question.n}
            label={en.answerLabel}
            text={text}
            setText={setText}
            onBusy={handleBusy}
          />
        </div>

        {tooLong && (
          <p role="alert" className="text-sm font-medium text-foreground">
            {en.answerTooLong}
          </p>
        )}

        <div
          className="flex flex-wrap items-start gap-3"
          onClickCapture={stopOnButtonClick}
        >
          {!alreadyAnswered && (
            <ActionButton
              key={`save-${question.n}`}
              label={en.saveAnswer}
              url="/api/interview"
              body={{ n: question.n, answer: text, earlier }}
              disabled={busy || empty || tooLong}
              onDone={handleReply}
              onError={(code) => {
                setEarlier(text);
                setAlreadyAnswered(code === "wrong_state");
              }}
            />
          )}
          {canSkip && empty && !busy && (
            <ActionButton
              key={`skip-${question.n}`}
              label={en.skip}
              url="/api/interview"
              body={{ n: question.n, skip: true }}
              onDone={handleReply}
            />
          )}
        </div>

        {alreadyAnswered && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="text-sm font-medium text-foreground">
              {en.alreadyAnswered}
            </p>
            <button
              type="button"
              onClick={() => {
                setAlreadyAnswered(false);
                router.refresh();
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {en.goOn}
            </button>
          </div>
        )}

        {question.round !== "basics" && (
          <Link
            href="/profile"
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.finishLater}
          </Link>
        )}
      </section>

      {question.round !== "basics" && (
        <Materials names={names} onNames={setNames} />
      )}
    </div>
  );
}
