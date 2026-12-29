"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { PostError, blockedCodes, errorMessages, post } from "@/lib/post";
import { MIN_VOICE_S, MOST_VOICE_S, toWav } from "@/lib/wav";
import en from "@/messages/en.json";

type Phase = "idle" | "starting" | "recording" | "stopping";

const WAV_HEAD = 44;
const WAV_BYTES_PER_SECOND = 48_000;
const MOST_MS = MOST_VOICE_S * 1000;
const TICK_MS = 250;

function stopTracks(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function VoiceOver({
  n,
  script,
  chapters,
}: {
  n: number;
  script: boolean;
  chapters: { index: number; title: string }[];
}) {
  const selectId = useId();
  const readyId = useId();

  const choices = [
    ...(script ? [{ value: "script", label: en.overScript, chapter: undefined }] : []),
    ...chapters.map((chapter) => ({
      value: `chapter:${chapter.index}`,
      label: chapter.title,
      chapter: chapter.index,
    })),
  ];

  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [recording, setRecording] = useState<Blob | null>(null);
  const [consent, setConsent] = useState(false);
  const [selectedValue, setSelectedValue] = useState(() => choices[0]?.value ?? "");
  const [making, setMaking] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [alertText, setAlertText] = useState<string | null>(null);

  const activeChoice =
    choices.find((choice) => choice.value === selectedValue) ?? choices[0] ?? null;

  const genRef = useRef(0);
  const recordingIdRef = useRef(0);
  const busyStartRef = useRef(false);
  const makingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const awakeRef = useRef<Promise<WakeLockSentinel | null> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repliesRef = useRef(new Map<string, string>());
  const selectedRef = useRef(activeChoice?.value ?? "");

  useLayoutEffect(() => {
    selectedRef.current = activeChoice?.value ?? "";
  }, [activeChoice?.value]);

  function clearTimers() {
    if (tickRef.current !== null) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (stopTimerRef.current !== null) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
  }

  // Next.js only hides a page that somebody leaves; stop the microphone and timers right away.
  useLayoutEffect(
    () => () => {
      genRef.current += 1;
      busyStartRef.current = false;
      clearTimers();
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder && recorder.state === "recording") {
        recorder.stop();
      }
      stopTracks(streamRef.current);
      streamRef.current = null;
      void awakeRef.current?.then((lock) => lock?.release());
      awakeRef.current = null;
      setPhase((now) => (now === "idle" ? now : "idle"));
    },
    [],
  );

  const blocked = errorCode !== null && blockedCodes.has(errorCode);
  const isRecording = phase === "recording";

  function handleStop() {
    clearTimers();
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") {
      stopTracks(streamRef.current);
      streamRef.current = null;
      recorderRef.current = null;
      void awakeRef.current?.then((lock) => lock?.release());
      awakeRef.current = null;
      setPhase("idle");
      return;
    }
    setPhase("stopping");
    recorder.stop();
  }

  async function handleStart() {
    if (busyStartRef.current || recorderRef.current !== null || makingRef.current) {
      return;
    }
    document.querySelectorAll("audio").forEach((audio) => audio.pause());

    recordingIdRef.current += 1;
    repliesRef.current.clear();
    setRecording(null);
    setAudioUrl(null);
    setElapsed(0);
    if (!blocked) {
      setErrorCode(null);
      setAlertText(null);
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setAlertText(en.micBlocked);
      return;
    }

    busyStartRef.current = true;
    setPhase("starting");
    const gen = ++genRef.current;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (gen === genRef.current) {
        busyStartRef.current = false;
        setPhase("idle");
        setAlertText(en.micBlocked);
      }
      return;
    }

    if (gen !== genRef.current) {
      stopTracks(stream);
      return;
    }

    let recorder: MediaRecorder;
    let awake: Promise<WakeLockSentinel | null> | undefined;
    const chunks: Blob[] = [];
    const onTrackEnded = () => {
      if (recorderRef.current === recorder && recorder.state === "recording") {
        clearTimers();
        setPhase("stopping");
        recorder.stop();
      }
    };

    try {
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };
      recorder.onstop = () => {
        clearTimers();
        for (const track of stream.getTracks()) {
          track.removeEventListener("ended", onTrackEnded);
        }
        stopTracks(stream);
        if (streamRef.current === stream) {
          streamRef.current = null;
        }
        if (recorderRef.current === recorder) {
          recorderRef.current = null;
        }
        void awake?.then((lock) => lock?.release());
        if (awakeRef.current === awake) {
          awakeRef.current = null;
        }
        if (gen !== genRef.current) return;

        const mimeType = recorder.mimeType || chunks[0]?.type || "";
        const blob = new Blob(chunks, mimeType ? { type: mimeType } : undefined);
        void (async () => {
          try {
            const wav = await toWav(blob);
            if (gen !== genRef.current) return;
            if (wav === null) {
              setRecording(null);
              setAlertText(en.overSilent);
            } else if ((wav.size - WAV_HEAD) / WAV_BYTES_PER_SECOND < MIN_VOICE_S) {
              setRecording(null);
              setAlertText(en.overShort);
            } else {
              setRecording(wav);
            }
          } catch {
            if (gen !== genRef.current) return;
            setRecording(null);
            setAlertText(en.errorFailed);
          } finally {
            if (gen === genRef.current) {
              setPhase("idle");
            }
          }
        })();
      };
      for (const track of stream.getAudioTracks()) {
        track.addEventListener("ended", onTrackEnded);
      }
      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start();
      const startedAt = Date.now();
      tickRef.current = setInterval(() => {
        setElapsed(
          Math.min(MOST_VOICE_S, Math.floor((Date.now() - startedAt) / 1000)),
        );
      }, TICK_MS);
      stopTimerRef.current = setTimeout(() => {
        if (recorderRef.current === recorder && recorder.state === "recording") {
          clearTimers();
          setPhase("stopping");
          recorder.stop();
        }
      }, MOST_MS);
      awake = navigator.wakeLock?.request("screen").catch(() => null);
      awakeRef.current = awake ?? null;
    } catch {
      clearTimers();
      for (const track of stream.getTracks()) {
        track.removeEventListener("ended", onTrackEnded);
      }
      stopTracks(stream);
      streamRef.current = null;
      recorderRef.current = null;
      void awake?.then((lock) => lock?.release());
      awakeRef.current = null;
      busyStartRef.current = false;
      setPhase("idle");
      setAlertText(en.micBlocked);
      return;
    }

    busyStartRef.current = false;
    setPhase("recording");
  }

  function handleSelect(value: string) {
    setSelectedValue(value);
    setAudioUrl(null);
    if (!blocked) {
      setErrorCode(null);
      setAlertText(null);
    }
  }

  async function handleMake() {
    if (
      makingRef.current ||
      !recording ||
      !consent ||
      !activeChoice ||
      phase !== "idle" ||
      blocked
    ) {
      return;
    }

    const recordingId = recordingIdRef.current;
    const choiceValue = activeChoice.value;
    const key = `${recordingId}:${choiceValue}`;
    const cached = repliesRef.current.get(key);
    if (cached !== undefined) {
      setErrorCode(null);
      setAlertText(null);
      setAudioUrl(cached);
      return;
    }

    makingRef.current = true;
    setMaking(true);
    setErrorCode(null);
    setAlertText(null);

    const form = new FormData();
    form.append("file", recording, "voice.wav");
    form.append("consent", "yes");
    if (activeChoice.chapter !== undefined) {
      form.append("chapter", String(activeChoice.chapter));
    }

    try {
      const reply = await post<{ audio: string }>(`/api/day/${n}/voiceover`, form);
      if (recordingId !== recordingIdRef.current) return;
      const url = `data:audio/mpeg;base64,${reply.audio}`;
      repliesRef.current.set(key, url);
      if (selectedRef.current === choiceValue) {
        setAudioUrl(url);
      }
    } catch (err) {
      if (recordingId !== recordingIdRef.current) return;
      const code = err instanceof PostError ? err.code : "failed";
      setErrorCode(code);
      setAlertText(errorMessages[code] ?? en.errorFailed);
    } finally {
      makingRef.current = false;
      setMaking(false);
    }
  }

  const recordLabel = isRecording
    ? en.overStop
    : phase === "stopping"
      ? en.overStop
      : recording
        ? en.overAgain
        : en.overStart;

  const canMake =
    recording !== null &&
    consent &&
    activeChoice !== null &&
    phase === "idle" &&
    !making &&
    !blocked;

  const statusText = making ? en.actionRunning : "";

  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border border-border bg-background p-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold tracking-tight text-foreground">
          {en.overTitle}
        </h3>
        <p className="wrap-break-word text-sm leading-relaxed text-muted">
          {en.overHint}
        </p>
      </div>

      <div className="flex flex-col items-start gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => (isRecording ? handleStop() : void handleStart())}
            disabled={phase === "starting" || phase === "stopping" || making}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {recordLabel}
          </button>
          {isRecording && (
            <span className="text-sm font-semibold tabular-nums text-muted">
              {en.overTime.replace("{n}", String(elapsed))}
            </span>
          )}
        </div>
        {recording !== null && phase === "idle" && (
          <p className="wrap-break-word text-sm font-medium text-foreground">
            {en.overHeard}
          </p>
        )}
      </div>

      <label className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-base text-foreground">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
        <span className="min-w-0 wrap-break-word leading-snug">
          {en.overConsent}
        </span>
      </label>

      {choices.length > 1 && activeChoice && (
        <div className="flex w-full flex-col gap-2">
          <label
            htmlFor={selectId}
            className="text-sm font-semibold text-foreground"
          >
            {en.overWhat}
          </label>
          <select
            id={selectId}
            value={activeChoice.value}
            onChange={(event) => handleSelect(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        type="button"
        onClick={() => void handleMake()}
        disabled={!canMake}
        aria-busy={making || undefined}
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
      >
        {making ? en.actionRunning : en.overMake}
      </button>

      {audioUrl && (
        <div className="flex w-full flex-col items-start gap-2">
          <p id={readyId} className="text-sm font-semibold text-foreground">
            {en.overReady}
          </p>
          <audio
            controls
            src={audioUrl}
            aria-labelledby={readyId}
            className="w-full"
          />
          <a
            href={audioUrl}
            download="voice-over.mp3"
            className="inline-flex min-h-11 items-center text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.overDownload}
          </a>
          <p className="wrap-break-word text-sm leading-relaxed text-muted">
            {en.overLabel}
          </p>
        </div>
      )}

      <p
        role="status"
        className={
          statusText
            ? "wrap-break-word text-sm font-medium text-foreground"
            : "sr-only"
        }
      >
        {statusText}
      </p>

      {alertText !== null && (
        <p
          role="alert"
          className="wrap-break-word text-sm font-medium text-foreground"
        >
          {alertText}
        </p>
      )}
    </div>
  );
}
