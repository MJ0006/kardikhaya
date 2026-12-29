import { CopyBox } from "@/components/CopyBox";
import { ImageCard } from "@/components/ImageCard";
import type { chaptersOf } from "@/lib/long-video";
import type { LongVideo } from "@/lib/prompts/long-video";
import en from "@/messages/en.json";

export function LongVideoView({
  chapters,
  frame,
  description,
  day,
}: {
  chapters: ReturnType<typeof chaptersOf>;
  frame: LongVideo["frame"];
  description: string;
  day: string;
}) {
  const totalSeconds = chapters.reduce(
    (sum, chapter) => sum + chapter.seconds,
    0,
  );
  const minutes = Math.max(1, Math.round(totalSeconds / 60));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold tracking-tight text-foreground">
          {en.longTitle}
        </h3>
        <p className="text-sm font-semibold text-muted">
          {en.longTime
            .replace("{n}", String(minutes))
            .replace("{chapters}", String(chapters.length))}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {chapters.map((chapter, index) => (
          <details
            key={`${chapter.index}:${chapter.at}`}
            open={index === 0}
            className="rounded-xl border border-border bg-background"
          >
            <summary className="min-h-11 cursor-pointer wrap-break-word px-4 py-2.5 text-sm font-semibold leading-6 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              {en.longChapter
                .replace("{at}", () => chapter.at)
                .replace("{title}", () => chapter.title)}
            </summary>
            <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
              {chapter.shots.map((shot, shotIndex) => (
                <div
                  key={`${shotIndex}:${shot.say}`}
                  className="flex flex-col gap-1"
                >
                  <p className="wrap-break-word text-sm text-muted">
                    {shot.show === null
                      ? en.shotTalk
                      : en.shotShow.replace("{what}", () => shot.show ?? "")}
                  </p>
                  <p className="wrap-break-word text-lg leading-relaxed text-foreground first-letter:uppercase">
                    {shot.say}
                  </p>
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>

      {frame && (
        <div className="flex flex-col gap-4 pt-1">
          {frame.titles.map((title, index) => (
            <CopyBox
              key={`${index}:${title}`}
              label={en.longTitles.replace("{n}", String(index + 1))}
              text={title}
              most={100}
            />
          ))}
          <CopyBox
            label={en.longDescription}
            text={description}
            most={5000}
          />
          <div className="flex flex-col gap-3 pt-1">
            <h4 className="text-base font-bold text-foreground">
              {en.longThumbnail}
            </h4>
            <ImageCard text={frame.thumbnail} day={day} wide />
          </div>
        </div>
      )}
    </div>
  );
}
