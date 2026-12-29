"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { PostError, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

type State = "off" | "loading" | "playing" | "paused";

// Reads a lesson or a video script aloud, part by part. The next part loads while one is heard.
export function HearLesson({
  n,
  files,
  script = false,
  disabled = false,
}: {
  // The day whose lesson is read. The finished example has fixed files instead.
  n?: number;
  files?: string[];
  // The script of that day instead of its lesson.
  script?: boolean;
  disabled?: boolean;
}) {
  const [state, setState] = useState<State>("off");
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  // Each part is paid once while the page is open.
  const loadedRef = useRef(new Map<number, Promise<string>>());
  const partRef = useRef(0);
  const partsRef = useRef(files?.length ?? 1);
  // Counts up with every start and stop, so that a part which arrives late is not played.
  const turnRef = useRef(0);

  function load(part: number): Promise<string> {
    if (files) return Promise.resolve(files[part]);
    const known = loadedRef.current.get(part);
    if (known) return known;
    const loading = post<{ audio: string; parts: number }>("/api/speak", { day: n, part, script }).then(
      (reply) => {
        partsRef.current = reply.parts;
        return `data:audio/mpeg;base64,${reply.audio}`;
      },
    );
    loadedRef.current.set(part, loading);
    loading.catch(() => loadedRef.current.delete(part));
    return loading;
  }

  async function play(part: number) {
    const audio = audioRef.current;
    if (!audio) return;
    const turn = ++turnRef.current;
    partRef.current = part;
    try {
      const src = await load(part);
      if (turn !== turnRef.current) return;
      audio.src = src;
      await audio.play();
      if (part + 1 < partsRef.current) load(part + 1).catch(() => {});
    } catch (err) {
      if (turn !== turnRef.current) return;
      // The phone wants one more tap before it makes a sound.
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setState("paused");
        return;
      }
      setState("off");
      setError(err instanceof PostError ? err.code : "failed");
    }
  }

  function press() {
    const audio = audioRef.current;
    if (!audio) return;
    if (state === "playing") {
      audio.pause();
      if (audio.ended) {
        // Between two parts: the next one must not start.
        turnRef.current++;
        setState("paused");
      }
      return;
    }
    // The lesson and the script stand on one page.
    document.querySelectorAll("audio").forEach((other) => other !== audio && other.pause());
    setError(null);
    const starts = state === "off" || audio.ended;
    if (starts) {
      // Or the part before is heard again until this one is there.
      audio.removeAttribute("src");
      audio.load();
    }
    // iPhones refuse sound that arrives later, unless play() was called during the tap.
    audio.play().catch(() => {});
    if (starts) {
      setState("loading");
      void play(partRef.current);
    }
  }

  function stop() {
    turnRef.current++;
    partRef.current = 0;
    audioRef.current?.pause();
    setState("off");
  }

  function goOn() {
    if (partRef.current + 1 < partsRef.current) void play(partRef.current + 1);
    else stop();
  }

  const leave = useCallback(() => {
    turnRef.current++;
    audioRef.current?.pause();
    setState((now) => (now === "loading" ? "off" : now));
  }, []);
  // Leaving the page, also when Next.js only hides it.
  useLayoutEffect(() => leave, [leave]);

  const labels: Record<State, string> = {
    off: script ? en.hearScript : en.hearLesson,
    loading: en.actionRunning,
    playing: en.hearPause,
    paused: en.hearOn,
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <audio
        ref={audioRef}
        onPlaying={() => setState("playing")}
        onPause={(event) => {
          // Also when a call comes in or the headphones go out. At its end a part pauses too.
          if (event.currentTarget.ended) return;
          turnRef.current++;
          setState((now) => (now === "playing" ? "paused" : "off"));
        }}
        onEnded={goOn}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={press}
          disabled={disabled || state === "loading"}
          aria-busy={state === "loading" || undefined}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {labels[state]}
        </button>
        {(state === "playing" || state === "paused") && (
          <button
            type="button"
            onClick={stop}
            className="inline-flex min-h-11 items-center justify-center px-3 text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.hearStop}
          </button>
        )}
      </div>
      <p className="text-sm leading-relaxed text-muted">{en.hearNote}</p>
      {error !== null && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {errorMessages[error] ?? en.errorFailed}
        </p>
      )}
    </div>
  );
}
