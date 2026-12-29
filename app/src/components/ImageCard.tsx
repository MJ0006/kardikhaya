"use client";

import { useEffect, useRef, useState } from "react";
import en from "@/messages/en.json";

const CARD_SIZE = {
  width: 1080,
  height: 1350,
  maxTextHeight: 900,
  startFont: 110,
};
const WIDE_SIZE = {
  width: 1280,
  height: 720,
  maxTextHeight: 460,
  startFont: 170,
};
const PADDING = 96;
const LINE_HEIGHT = 1.35;
const MIN_FONT = 40;
const FONT_STEP = 4;
const META_FONT = 44;
const FONT_FAMILY = 'system-ui, "Noto Sans", "Nirmala UI", sans-serif';
const BG_COLOUR = "#f5b301";
const TEXT_COLOUR = "#1f1a10";

function breakWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number,
  segmenter: Intl.Segmenter,
): string[] {
  const parts: string[] = [];
  let current = "";
  for (const { segment } of segmenter.segment(word)) {
    const next = current + segment;
    if (current !== "" && ctx.measureText(next).width > maxWidth) {
      parts.push(current);
      current = segment;
    } else {
      current = next;
    }
  }
  if (current !== "") {
    parts.push(current);
  }
  return parts;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  segmenter: Intl.Segmenter,
): { lines: string[]; overflowed: boolean } {
  const lines: string[] = [];
  let overflowed = false;
  const words = text.trim().split(/\s+/).filter(Boolean);
  let current = "";

  for (const word of words) {
    const candidate = current === "" ? word : `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current !== "") {
      lines.push(current);
      current = "";
    }
    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
    } else {
      overflowed = true;
      const pieces = breakWord(ctx, word, maxWidth, segmenter);
      lines.push(...pieces.slice(0, -1));
      current = pieces.at(-1) ?? "";
    }
  }

  if (current !== "") {
    lines.push(current);
  }
  return { lines, overflowed };
}

function drawCard(
  canvas: HTMLCanvasElement,
  text: string,
  day: string,
  wide: boolean,
): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  const { width, height, maxTextHeight, startFont } = wide
    ? WIDE_SIZE
    : CARD_SIZE;
  const maxTextWidth = width - PADDING * 2;

  ctx.fillStyle = BG_COLOUR;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = TEXT_COLOUR;
  ctx.textAlign = "left";

  ctx.font = `bold ${META_FONT}px ${FONT_FAMILY}`;
  ctx.textBaseline = "top";
  ctx.fillText(day, PADDING, PADDING);

  ctx.textBaseline = "bottom";
  ctx.fillText(en.appName, PADDING, height - PADDING);

  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let size = startFont;
  let lines: string[] = [];

  for (;;) {
    ctx.font = `bold ${size}px ${FONT_FAMILY}`;
    const wrapped = wrapLines(ctx, text, maxTextWidth, segmenter);
    const fitsHeight = wrapped.lines.length * size * LINE_HEIGHT <= maxTextHeight;
    lines = wrapped.lines;
    if ((!wrapped.overflowed && fitsHeight) || size === MIN_FONT) {
      break;
    }
    size = Math.max(MIN_FONT, size - FONT_STEP);
  }

  const lineHeight = size * LINE_HEIGHT;
  const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2;
  ctx.font = `bold ${size}px ${FONT_FAMILY}`;
  ctx.textBaseline = "middle";
  lines.forEach((line, index) => {
    ctx.fillText(line, PADDING, startY + index * lineHeight);
  });

  return true;
}

export function ImageCard({
  text,
  day,
  wide = false,
}: {
  text: string;
  day: string;
  wide?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const { width, height } = wide ? WIDE_SIZE : CARD_SIZE;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ok = drawCard(canvas, text, day, wide);
    if (!ok) {
      queueMicrotask(() => setFailed(true));
    }
  }, [text, day, wide]);

  function handleDownload() {
    setFailed(false);
    const canvas = canvasRef.current;
    if (!canvas || !canvas.getContext("2d")) {
      setFailed(true);
      return;
    }
    const base = day.trim().toLowerCase().replace(/\s+/g, "-");
    const filename = wide ? `${base}-video.png` : `${base}.png`;
    canvas.toBlob((blob) => {
      if (!blob) {
        setFailed(true);
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        role="img"
        aria-label={text}
        className="h-auto w-full max-w-90 rounded-xl border border-border"
      />
      <button
        type="button"
        onClick={handleDownload}
        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-base font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.imageDownload}
      </button>
      {failed && (
        <p role="alert" className="text-sm font-medium text-foreground">
          {en.imageFailed}
        </p>
      )}
    </div>
  );
}
