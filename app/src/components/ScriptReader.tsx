"use client";

import { useEffect, useRef, useState } from "react";
import { HearLesson } from "@/components/HearLesson";
import type { Video } from "@/lib/prompts/content";
import en from "@/messages/en.json";

type Phase = "idle" | "starting" | "recording" | "stopping";

function extensionFor(mimeType: string): string {
  if (mimeType.includes("mp4")) return "m4a";
  if (mimeType.includes("ogg")) return "ogg";
  return "webm";
}

function stopTracks(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function ScriptReader({
  n,
  video,
  title,
  heading = "h3",
}: {
  // The day of the script. The finished example has none, and no voice for its script.
  n?: number;
  video: Video;
  title: string;
  heading?: "h2" | "h3";
}) {
  const Heading = heading;
  const SubHeading = heading === "h2" ? "h3" : "h4";
  const headingClass =
    heading === "h2"
      ? "text-xl font-bold tracking-tight text-foreground"
      : "text-lg font-bold tracking-tight text-foreground";
  const subHeadingClass =
    heading === "h2"
      ? "text-lg font-bold tracking-tight text-foreground"
      : "text-base font-bold text-foreground";

  const [phase, setPhase] = useState<Phase>("idle");
  const [micError, setMicError] = useState(false);
  const [saved, setSaved] = useState<{ url: string; filename: string } | null>(
    null,
  );

  const genRef = useRef(0);
  const busyStartRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const urlRef = useRef<string | null>(null);

  // Next.js only hides a page that somebody leaves. What they recorded, also a part of it, is still there when they come back.
  useEffect(
    () => () => {
      genRef.current += 1;
      busyStartRef.current = false;
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      stopTracks(streamRef.current);
      streamRef.current = null;
      setPhase((now) => (now === "starting" ? "idle" : now));
    },
    [],
  );

  function handleStop() {
    genRef.current += 1;
    busyStartRef.current = false;
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") {
      stopTracks(streamRef.current);
      streamRef.current = null;
      recorderRef.current = null;
      setPhase("idle");
      return;
    }
    setPhase("stopping");
    recorder.stop();
  }

  async function handleStart() {
    if (busyStartRef.current || recorderRef.current !== null) return;
    document.querySelectorAll("audio").forEach((audio) => audio.pause());
    setMicError(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(true);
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
        setMicError(true);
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
        const mimeType = recorder.mimeType || chunks[0]?.type || "";
        const blob = new Blob(chunks, mimeType ? { type: mimeType } : undefined);
        const url = URL.createObjectURL(blob);
        if (urlRef.current !== null) {
          URL.revokeObjectURL(urlRef.current);
        }
        urlRef.current = url;
        setSaved({ url, filename: `my-voice.${extensionFor(mimeType)}` });
        setPhase("idle");
      };
      for (const track of stream.getAudioTracks()) {
        track.addEventListener("ended", onTrackEnded);
      }
      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start();
      // Nobody touches the screen while they read, and a dark phone can stop the recording.
      awake = navigator.wakeLock?.request("screen").catch(() => null);
    } catch {
      for (const track of stream.getTracks()) {
        track.removeEventListener("ended", onTrackEnded);
      }
      stopTracks(stream);
      streamRef.current = null;
      recorderRef.current = null;
      busyStartRef.current = false;
      setPhase("idle");
      setMicError(true);
      return;
    }

    busyStartRef.current = false;
    setPhase("recording");
  }

  const totalSeconds = video.shots.reduce((sum, shot) => sum + shot.seconds, 0);
  const isRecording = phase === "recording";
  const buttonLabel =
    phase === "recording" || phase === "stopping"
      ? en.readStop
      : saved
        ? en.readAgain
        : en.readStart;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading className={headingClass}>{title}</Heading>
        <p className="text-sm font-semibold text-muted">
          {en.videoTime.replace("{n}", String(totalSeconds))}
        </p>
      </div>

      {/* Or the AI voice would be in their recording. */}
      {n !== undefined && <HearLesson n={n} script disabled={phase !== "idle"} />}

      <ol className="flex flex-col gap-3">
        {video.shots.map((shot, index) => (
          <li
            key={`${index}:${shot.say}`}
            className="flex flex-col gap-2 rounded-xl border border-border bg-background p-4"
          >
            <div className="flex flex-col gap-0.5 text-sm text-muted">
              <span className="font-semibold">
                {en.shotTime.replace("{n}", String(shot.seconds))}
              </span>
              <span className="wrap-break-word">
                {shot.show === null
                  ? en.shotTalk
                  : en.shotShow.replace("{what}", shot.show)}
              </span>
            </div>
            <p className="wrap-break-word text-xl leading-relaxed text-foreground first-letter:uppercase">
              {shot.say}
            </p>
          </li>
        ))}
      </ol>

      {/* The script is longer than a phone. While it records, the button to stop stays in reach. */}
      <div
        className={`flex flex-col items-start gap-3 rounded-xl border border-border bg-background p-4 ${isRecording ? "sticky bottom-3" : ""}`}
      >
        <div className="flex flex-col gap-1">
          <SubHeading className={subHeadingClass}>{en.readTitle}</SubHeading>
          <p className="text-sm leading-relaxed text-muted">{en.readHint}</p>
        </div>
        <button
          type="button"
          onClick={() => (isRecording ? handleStop() : void handleStart())}
          disabled={phase === "starting" || phase === "stopping"}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {buttonLabel}
        </button>
        {micError && (
          <p role="alert" className="text-sm font-medium text-foreground">
            {en.micBlocked}
          </p>
        )}
        {saved && !isRecording && (
          <div className="flex w-full flex-col items-start gap-2">
            <audio
              controls
              src={saved.url}
              aria-label={en.readPlay}
              className="w-full"
            />
            <a
              href={saved.url}
              download={saved.filename}
              className="inline-flex min-h-11 items-center text-base font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {en.readDownload}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
