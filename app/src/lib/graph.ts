import type { Topic } from "./prompts/ideas";
import type { BrandMap, Project } from "./prompts/profile";

export type Dot = {
  kind: "person" | "topic" | "subtopic" | "project" | "day" | "idea";
  name: string;
  // The number of a topic or a day, to be read inside the dot.
  number?: number;
  href: string;
  x: number;
  y: number;
};

export type Graph = { dots: Dot[]; lines: [number, number][]; width: number; height: number };

// As wide as the box on a phone of 360 pixels, so that one unit is one pixel there.
const WIDTH = 276;
const EDGE = 22;
// Every dot is a button of 44 pixels.
const APART = 45;
const LENGTH: Record<Dot["kind"], number> = { person: 0, topic: 70, subtopic: 52, project: 95, day: 48, idea: 48 };

type Placed = { topic: Pick<Topic, "title" | "pillar"> & Partial<Pick<Topic, "subtopic" | "about">> };

// Everything they told and did, as dots with a line wherever two belong together. The same data always gives the same drawing.
export function graphOf(
  map: BrandMap,
  person: string,
  projects: (Pick<Project, "name"> & Partial<Project>)[],
  days: (Placed & { day_number: number })[],
  ideas: Placed["topic"][],
  // page: the start of the anchors, because Next.js keeps other pages hidden in the same document.
  { page, dayHref }: { page: string; dayHref: (n: number) => string },
): Graph {
  const dots: Omit<Dot, "x" | "y">[] = [{ kind: "person", name: person, href: `#${page}-map` }];
  const lines: [number, number][] = [];
  const add = (dot: Omit<Dot, "x" | "y">, to: number[]) => {
    const at = dots.push(dot) - 1;
    lines.push(...to.map((other): [number, number] => [other, at]));
    return at;
  };
  const topics = map.pillars.map(({ name, subtopics }, i) => {
    const href = `#${page}-topic-${i + 1}`;
    const at = add({ kind: "topic", name, number: i + 1, href }, [0]);
    return { name, at, subtopics: subtopics.map((sub) => ({ name: sub, at: add({ kind: "subtopic", name: sub, href }, [at]) })) };
  });
  const works = projects.map(({ name, for_whom, experience }, i) => ({
    name,
    at: add({ kind: "project", name: name.trim() || for_whom?.trim() || experience || "", href: `#${page}-project-${i + 1}` }, [0]),
  }));
  // The closest thing in the map that they belong to. After a new map, an old day may belong to the person only.
  const homes = ({ pillar, subtopic, about }: Placed["topic"]) => {
    const topic = topics.find(({ name }) => name === pillar);
    const work = works.find(({ name }) => name === about?.name);
    const near = topic?.subtopics.find(({ name }) => name === subtopic) ?? topic;
    return near || work ? [near, work].flatMap((home) => (home ? [home.at] : [])) : [0];
  };
  for (const { day_number: number, topic } of days) {
    add({ kind: "day", name: topic.title, number, href: dayHref(number) }, homes(topic));
  }
  for (const idea of ideas) add({ kind: "idea", name: idea.title, href: `#${page}-ideas` }, homes(idea));

  return { ...place(dots, lines), lines };
}

// Lines pull their dots together, dots push each other away, and in the end no two are closer than a finger is wide.
function place(dots: Omit<Dot, "x" | "y">[], lines: [number, number][]): Omit<Graph, "lines"> {
  const height = Math.max(WIDTH, Math.ceil((dots.length * APART * APART * 1.9) / WIDTH));
  const middle = { x: WIDTH / 2, y: height / 2 };
  const first = dots.map((_, i) => lines.find(([, to]) => to === i)?.[0] ?? 0);
  const spots: { x: number; y: number }[] = [];
  dots.forEach((dot, i) => {
    if (i === 0) return spots.push({ ...middle });
    const home = spots[first[i]];
    // The golden angle never puts two dots on the same line.
    const angle = i * 2.39996;
    spots.push({ x: home.x + Math.cos(angle) * LENGTH[dot.kind], y: home.y + Math.sin(angle) * LENGTH[dot.kind] });
  });
  const move = (i: number, x: number, y: number) => {
    if (i === 0) return;
    spots[i].x = Math.min(WIDTH - EDGE, Math.max(EDGE, spots[i].x + x));
    spots[i].y = Math.min(height - EDGE, Math.max(EDGE, spots[i].y + y));
  };
  const ROUNDS = 600;
  for (let round = 0; round < ROUNDS; round++) {
    const calm = 1 - round / ROUNDS;
    // In the last third only the distance counts.
    const pulls = round < ROUNDS * 0.66;
    if (pulls) {
      for (const [a, b] of lines) {
        const x = spots[b].x - spots[a].x;
        const y = spots[b].y - spots[a].y;
        const far = Math.hypot(x, y) || 1;
        const pull = ((far - LENGTH[dots[b].kind]) / far) * 0.12 * calm;
        move(a, x * pull, y * pull);
        move(b, -x * pull, -y * pull);
      }
    }
    for (let a = 0; a < spots.length; a++) {
      for (let b = a + 1; b < spots.length; b++) {
        const x = spots[b].x - spots[a].x || 0.01 * (b - a);
        const y = spots[b].y - spots[a].y || 0.01;
        const far = Math.hypot(x, y);
        const least = pulls ? APART * 1.5 : APART + 0.5;
        if (far >= least) continue;
        const push = ((least - far) / far) * (pulls ? 0.25 * calm : 0.5);
        move(a, -x * push, -y * push);
        move(b, x * push, y * push);
      }
    }
  }
  return {
    dots: dots.map((dot, i) => ({ ...dot, x: Math.round(spots[i].x * 10) / 10, y: Math.round(spots[i].y * 10) / 10 })),
    width: WIDTH,
    height,
  };
}
