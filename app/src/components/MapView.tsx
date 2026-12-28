import type { ReactNode } from "react";
import { MapDrawing } from "@/components/MapDrawing";
import { PlanSteps } from "@/components/PlanSteps";
import { Progress } from "@/components/Progress";
import type { Graph } from "@/lib/graph";
import type { BrandMap } from "@/lib/prompts/profile";
import { planOf } from "@/lib/steps";
import en from "@/messages/en.json";

export function MapView({
  map,
  page,
  graph,
  more,
  canMark,
  underTopic,
  after,
  heading = "h1",
}: {
  map: BrandMap;
  page: "profile" | "sample";
  graph: Graph;
  more?: number;
  canMark?: boolean;
  underTopic?: (name: string) => ReactNode;
  after?: ReactNode;
  heading?: "h1" | "h2";
}) {
  const Title = heading;
  const Section = heading === "h1" ? "h2" : "h3";
  const Topic = heading === "h1" ? "h3" : "h4";
  const capitalize =
    heading === "h1"
      ? "[&_:is(h3,p,li)]:first-letter:uppercase"
      : "[&_:is(h4,p,li)]:first-letter:uppercase";
  const plan = planOf(map);
  const doneCount = plan.filter((item) => item.done).length;
  const now = doneCount < plan.length ? doneCount + 1 : undefined;

  return (
    <section
      id={`${page}-map`}
      className={`scroll-mt-4 flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5 ${capitalize}`}
    >
      <Title className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {en.mapTitle}
      </Title>
      <p className="wrap-break-word text-xl font-semibold leading-snug text-foreground sm:text-2xl">
        {map.one_line}
      </p>

      <MapDrawing graph={graph} heading={Section} more={more} />

      <div className="flex flex-col gap-1">
        <Section className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.mapWho}
        </Section>
        <p className="wrap-break-word text-base leading-relaxed text-foreground">
          {map.who_you_help}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <Section className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.mapNow}
        </Section>
        <p className="wrap-break-word text-base leading-relaxed text-foreground">
          {map.point_a}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <Section className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.mapThen}
        </Section>
        <p className="wrap-break-word text-base leading-relaxed text-foreground">
          {map.point_b}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Section className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.mapTopics}
        </Section>
        <div className="flex flex-col gap-3">
          {map.pillars.map((pillar, index) => (
            <div
              key={`${index}:${pillar.name}`}
              id={`${page}-topic-${index + 1}`}
              className="scroll-mt-4 flex flex-col gap-1.5"
            >
              <Topic className="flex items-start gap-2.5 text-base font-semibold text-foreground">
                <span
                  aria-hidden="true"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 wrap-break-word first-letter:uppercase">
                  {pillar.name}
                </span>
              </Topic>
              <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed text-muted">
                {pillar.subtopics.map((subtopic, subIndex) => (
                  <li
                    key={`${subIndex}:${subtopic}`}
                    className="wrap-break-word"
                  >
                    {subtopic}
                  </li>
                ))}
              </ul>
              {underTopic?.(pillar.name)}
            </div>
          ))}
          {after}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Section className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.mapSteps}
        </Section>
        <Progress
          label={en.planCount
            .replace("{n}", String(doneCount))
            .replace("{total}", String(plan.length))}
          done={doneCount}
          total={plan.length}
          now={now}
        />
        <PlanSteps plan={plan} canMark={Boolean(canMark)} />
      </div>
    </section>
  );
}
