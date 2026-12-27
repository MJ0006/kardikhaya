"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { LOOK_MS, pauseFinder } from "@/lib/pause";
import { PostError, errorMessages, post } from "@/lib/post";
import en from "@/messages/en.json";

const PIECE_MS = 25_000;
// The server counts the length of a piece from its size.
const BITS_PER_SECOND = 64_000;
const MIN_BYTES = 1_000;
const NOTHING_MS = 5_000;
const RETRY_MS = 2_000;

type Piece = {
  blob: Blob;
  durationMs: number;
};

type MessageKey = "micBlocked" | "micStopped" | "voiceNothing";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function extensionFor(mimeType: string): string {
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return "mp3";
  return "webm";
}

function appendToDraft(old: string, addition: string): string {
  if (old === "" || /\s$/.test(old)) {
    return `${old}${addition}`;
  }
  return `${old} ${addition}`;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function VoiceInput({
  label,
  text,
  setText,
  onBusy,
}: {
  label: string;
  text: string;
  setText: (change: string | ((old: string) => string)) => void;
  onBusy: (busy: boolean) => void;
}) {
  const textareaId = useId();
  const [starting, setStarting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [pendingStops, setPendingStops] = useState(0);
  const [queueCount, setQueueCount] = useState(0);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [message, setMessage] = useState<MessageKey | null>(null);

  const setTextRef = useRef(setText);
  const onBusyRef = useRef(onBusy);
  const genRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const trackListenerRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lookRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const startedAtRef = useRef(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const queueRef = useRef<Piece[]>([]);
  const processingRef = useRef(false);
  const heardRef = useRef(false);

  useEffect(() => {
    setTextRef.current = setText;
  }, [setText]);

  useEffect(() => {
    onBusyRef.current = onBusy;
  }, [onBusy]);

  const busy = starting || recording || pendingStops > 0 || queueCount > 0;

  useEffect(() => {
    onBusyRef.current(busy);
  }, [busy]);

  const releaseWakeLock = useCallback(() => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (sentinel) {
      void sentinel.release().catch(() => {});
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (
      streamRef.current === null ||
      document.visibilityState !== "visible" ||
      !("wakeLock" in navigator)
    ) {
      return;
    }
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      if (streamRef.current === null) {
        void sentinel.release().catch(() => {});
        return;
      }
      wakeLockRef.current = sentinel;
    } catch {
      // Refusal is ignored.
    }
  }, []);

  const pause = useCallback(() => {
    genRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;

    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (lookRef.current !== null) {
      clearInterval(lookRef.current);
      lookRef.current = null;
    }
    void audioRef.current?.close().catch(() => {});
    audioRef.current = null;

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state === "recording") {
      setPendingStops((count) => count + 1);
      recorder.stop();
    }

    const trackListener = trackListenerRef.current;
    trackListenerRef.current = null;
    if (stream) {
      for (const track of stream.getAudioTracks()) {
        if (trackListener) {
          track.removeEventListener("mute", trackListener);
          track.removeEventListener("ended", trackListener);
        }
        track.stop();
      }
    }

    releaseWakeLock();
    setStarting(false);
    setRecording(false);
    setSeconds(0);
  }, [releaseWakeLock]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && streamRef.current !== null) {
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      pause();
    };
  }, [pause, requestWakeLock]);

  const drainQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setQueueError(null);

    try {
      while (queueRef.current.length > 0) {
        const piece = queueRef.current[0];
        const formData = new FormData();
        formData.append(
          "file",
          piece.blob,
          `part.${extensionFor(piece.blob.type)}`,
        );

        let attempt = 0;
        let succeeded = false;
        while (!succeeded) {
          try {
            const reply = await post<{ text?: unknown }>(
              "/api/transcribe",
              formData,
            );
            const words =
              typeof reply.text === "string" ? reply.text.trim() : "";
            if (words === "") {
              // Silence after some words is only somebody thinking.
              if (!heardRef.current && piece.durationMs >= NOTHING_MS) {
                setMessage("voiceNothing");
              }
            } else {
              heardRef.current = true;
              setTextRef.current((old) => appendToDraft(old, words));
              setMessage((prev) => (prev === "voiceNothing" ? null : prev));
            }
            succeeded = true;
          } catch (err) {
            const code = err instanceof PostError ? err.code : "failed";
            if (code === "failed" && attempt === 0) {
              attempt = 1;
              await sleep(RETRY_MS);
              continue;
            }
            setQueueError(code);
            return;
          }
        }

        queueRef.current.shift();
        setQueueCount(queueRef.current.length);
      }
    } finally {
      processingRef.current = false;
    }
  }, []);

  const enqueue = useCallback(
    (piece: Piece) => {
      queueRef.current.push(piece);
      setQueueCount(queueRef.current.length);
      void drainQueue();
    },
    [drainQueue],
  );

  async function handleRecord() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("micBlocked");
      return;
    }

    const gen = ++genRef.current;
    heardRef.current = false;
    // Or the microphone hears the lesson that is read aloud.
    document.querySelectorAll("audio").forEach((audio) => audio.pause());
    setStarting(true);
    setMessage(null);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (gen === genRef.current) {
        setStarting(false);
        setMessage("micBlocked");
      }
      return;
    }

    if (gen !== genRef.current) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return;
    }

    const onTrackStop = () => {
      if (streamRef.current !== stream) return;
      pause();
      setMessage("micStopped");
    };

    // A piece ends in the first pause after two seconds. Without a pause it ends after PIECE_MS.
    let canEnd = pauseFinder();

    function endPiece(activeStream: MediaStream) {
      const recorder = recorderRef.current;
      if (recorder?.state !== "recording") return;
      setPendingStops((count) => count + 1);
      recorder.stop();
      startPiece(activeStream);
    }

    function listenForPauses(activeStream: MediaStream) {
      const audio = new AudioContext();
      audioRef.current = audio;
      const analyser = audio.createAnalyser();
      audio.createMediaStreamSource(activeStream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      lookRef.current = setInterval(() => {
        // Some phones stop the sound here for a while. Then pieces end after PIECE_MS.
        if (audio.state !== "running") return;
        analyser.getFloatTimeDomainData(samples);
        const power = samples.reduce((sum, x) => sum + x * x, 0);
        if (canEnd(Math.sqrt(power / samples.length))) endPiece(activeStream);
      }, LOOK_MS);
    }

    function startPiece(activeStream: MediaStream) {
      const recorder = new MediaRecorder(activeStream, {
        audioBitsPerSecond: BITS_PER_SECOND,
      });
      const chunks: Blob[] = [];
      const pieceStartedAt = Date.now();
      recorderRef.current = recorder;
      canEnd = pauseFinder();

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
        if (
          recorderRef.current === recorder &&
          Date.now() - pieceStartedAt >= PIECE_MS
        ) {
          endPiece(activeStream);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || chunks[0]?.type || "audio/webm";
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size >= MIN_BYTES) {
          enqueue({ blob, durationMs: Date.now() - pieceStartedAt });
        }
        setPendingStops((count) => Math.max(0, count - 1));
      };

      recorder.start(1000);
    }

    try {
      streamRef.current = stream;
      trackListenerRef.current = onTrackStop;
      for (const track of stream.getAudioTracks()) {
        track.addEventListener("mute", onTrackStop);
        track.addEventListener("ended", onTrackStop);
      }
      startPiece(stream);
      listenForPauses(stream);
    } catch {
      pause();
      setMessage("micBlocked");
      return;
    }

    startedAtRef.current = Date.now();
    setStarting(false);
    setRecording(true);
    setSeconds(0);
    timerRef.current = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 500);
    void requestWakeLock();
  }

  function handleLeaveOut() {
    if (queueRef.current.length === 0 || processingRef.current) return;
    queueRef.current.shift();
    setQueueCount(queueRef.current.length);
    setTextRef.current((old) =>
      old === "" ? " [...] " : `${old.trimEnd()} [...] `,
    );
    void drainQueue();
  }

  const waiting = !recording && queueCount > 0 && queueError === null;
  const recordLabel = text.length > 0 ? en.recordMore : en.record;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {recording ? (
          <button
            type="button"
            onClick={pause}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.pause}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleRecord()}
            disabled={starting}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {recordLabel}
          </button>
        )}
        {recording && (
          <span className="text-sm font-medium tabular-nums text-muted">
            {formatTime(seconds)}
          </span>
        )}
      </div>

      <p className="text-sm leading-relaxed text-muted">{en.voiceHint}</p>

      <div role="status" aria-live="polite" className="flex flex-col gap-1">
        {queueError !== null ? (
          <>
            <p className="text-sm font-medium text-foreground">
              {errorMessages[queueError] ?? en.errorFailed}
            </p>
            <p className="text-sm leading-relaxed text-muted">
              {en.voiceMissing}
            </p>
          </>
        ) : (
          <>
            {message !== null && (
              <p className="text-sm font-medium text-foreground">
                {en[message]}
              </p>
            )}
            {waiting && (
              <p className="text-sm font-medium text-muted">
                {en.voiceWaiting}
              </p>
            )}
          </>
        )}
      </div>

      {queueError !== null && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void drainQueue()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.tryAgain}
          </button>
          <button
            type="button"
            onClick={handleLeaveOut}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {en.leaveOut}
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label
          htmlFor={textareaId}
          className="text-sm font-semibold text-foreground"
        >
          {label}
        </label>
        <textarea
          id={textareaId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          className="min-h-36 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </div>
    </div>
  );
}
