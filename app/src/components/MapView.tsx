import type { ReactNode } from "react";
import type { BrandMap } from "@/lib/prompts/profile";
import en from "@/messages/en.json";

export function MapView({
  map,
  underTopic,
  after,
  heading = "h1",
}: {
  map: BrandMap;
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

  return (
    <section
      className={`flex flex-col gap-5 rounded-2xl border border-border bg-surface p-5 ${capitalize}`}
    >
      <Title className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {en.mapTitle}
      </Title>
      <p className="wrap-break-word text-xl font-semibold leading-snug text-foreground sm:text-2xl">
        {map.one_line}
      </p>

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
              className="flex flex-col gap-1.5"
            >
              <Topic className="wrap-break-word text-base font-semibold text-foreground">
                {pillar.name}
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

      <div className="flex flex-col gap-1.5">
        <Section className="text-sm font-semibold uppercase tracking-wider text-muted">
          {en.mapSteps}
        </Section>
        <ol className="list-decimal space-y-1.5 pl-5 text-base leading-relaxed text-foreground">
          {map.next_steps.map((step, index) => (
            <li key={`${index}:${step}`} className="wrap-break-word">
              {step}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
