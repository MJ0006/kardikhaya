import { describe, expect, it } from "vitest";
import { graphOf, type Graph } from "./graph";
import type { BrandMap } from "./prompts/profile";

const map = {
  pillars: [
    { name: "Prices", subtopics: ["Hours", "Paper"] },
    { name: "Colours", subtopics: ["Green", "Lake", "Sky"] },
    { name: "Exhibition", subtopics: ["Stories", "Guests"] },
  ],
} as BrandMap;
const where = { page: "profile", dayHref: (n: number) => `/day/${n}` };
const about = (name: string) => ({ name, for_whom: "", experience: "" });
const closest = ({ dots }: Graph) =>
  Math.min(...dots.flatMap((a, i) => dots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
const linked = ({ dots, lines }: Graph, name: string) => {
  const at = dots.findIndex((dot) => dot.name === name);
  return lines.filter((line) => line.includes(at)).map(([a, b]) => dots[a === at ? b : a].name).sort();
};

describe("graphOf", () => {
  const days = [
    { day_number: 1, topic: { title: "Count the hours", pillar: "Prices", subtopic: "Hours", about: about("Paintings") } },
    { day_number: 2, topic: { title: "Own idea", pillar: "Colours" } },
    { day_number: 3, topic: { title: "From an old map", pillar: "Gone" } },
  ];
  const graph = graphOf(map, "Meena", [{ name: "Paintings" }, { name: "Sunday class" }], days, [{ title: "Invite guests", pillar: "Exhibition", subtopic: "Guests" }], where);

  it("draws a line wherever two belong together", () => {
    expect(linked(graph, "Meena")).toEqual(["Colours", "Exhibition", "From an old map", "Paintings", "Prices", "Sunday class"]);
    expect(linked(graph, "Count the hours")).toEqual(["Hours", "Paintings"]);
    expect(linked(graph, "Own idea")).toEqual(["Colours"]);
    expect(linked(graph, "Guests")).toEqual(["Exhibition", "Invite guests"]);
  });

  it("leads to the day or to the place on the page", () => {
    const href = (name: string) => graph.dots.find((dot) => dot.name === name)?.href;
    expect([href("Own idea"), href("Green"), href("Sunday class"), href("Invite guests")]).toEqual(["/day/2", "#profile-topic-2", "#profile-project-2", "#profile-ideas"]);
  });

  it("gives a work without a name another word, and still finds its days", () => {
    const { dots, lines } = graphOf(map, "Meena", [{ name: "", for_whom: "buyers", experience: "I sold 3." }], [{ day_number: 1, topic: { title: "A day", pillar: "Gone", about: about("") } }], [], where);
    const work = dots.findIndex((dot) => dot.kind === "project");
    expect(dots[work].name).toBe("buyers");
    expect(lines).toContainEqual([work, dots.findIndex((dot) => dot.kind === "day")]);
  });

  it("gives the same drawing for the same data", () => {
    expect(graphOf(map, "Meena", [{ name: "Paintings" }, { name: "Sunday class" }], days, [{ title: "Invite guests", pillar: "Exhibition", subtopic: "Guests" }], where)).toEqual(graph);
  });

  it.each([0, 1, 5, 20, 60])("keeps every dot apart from the others and inside the box after %i days", (count) => {
    const many = Array.from({ length: count }, (_, i) => ({
      day_number: i + 1,
      topic: { title: `Day ${i + 1}`, pillar: map.pillars[i % 3].name, subtopic: map.pillars[i % 3].subtopics[i % 2], about: about(i % 2 ? "Paintings" : "None") },
    }));
    const drawn = graphOf(map, "Meena", [{ name: "Paintings" }], many, days.map((day) => day.topic), where);
    expect(closest(drawn)).toBeGreaterThanOrEqual(44);
    for (const { x, y } of drawn.dots) {
      expect(x).toBeGreaterThanOrEqual(22);
      expect(x).toBeLessThanOrEqual(drawn.width - 22);
      expect(y).toBeGreaterThanOrEqual(22);
      expect(y).toBeLessThanOrEqual(drawn.height - 22);
    }
  });

  it("keeps every dot apart when all belong to the same one", () => {
    const same = Array.from({ length: 30 }, (_, i) => ({ day_number: i + 1, topic: { title: `Day ${i + 1}`, pillar: "Gone" } }));
    expect(closest(graphOf(map, "Meena", [], same, [], where))).toBeGreaterThanOrEqual(44);
  });
});
