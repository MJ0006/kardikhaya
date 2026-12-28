"use client";

import { useEffect, useState } from "react";
import en from "@/messages/en.json";

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function StepVideo({
  video,
  at,
  title,
}: {
  video: string;
  at: number;
  title: string;
}) {
  const [open, setOpen] = useState(false);

  // Next.js only hides a page that somebody leaves. Closing the frame stops the video.
  useEffect(() => () => setOpen(false), []);

  const label =
    at > 0 ? en.stepWatchAt.replace("{time}", formatTime(at)) : en.stepWatch;

  function handleWatch() {
    document.querySelectorAll("audio").forEach((audio) => audio.pause());
    setOpen(true);
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {open ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video}?start=${at}&autoplay=1&rel=0`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="aspect-video w-full rounded-xl border border-border bg-background"
        />
      ) : (
        <button
          type="button"
          onClick={handleWatch}
          className="inline-flex min-h-11 max-w-full items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {label}
        </button>
      )}
      <a
        href={`https://www.youtube.com/watch?v=${video}&t=${at}s`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.stepOnYouTube}
      </a>
    </div>
  );
}
