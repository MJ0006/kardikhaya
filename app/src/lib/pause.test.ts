import { describe, expect, it } from "vitest";
import { LOOK_MS, pauseFinder } from "./pause";

// Feeds [loudness, milliseconds] parts and returns the time of the first cut, or null.
function firstCut(parts: [number, number][]): number | null {
  const canEnd = pauseFinder();
  let time = 0;
  for (const [loudness, ms] of parts) {
    for (let t = 0; t < ms; t += LOOK_MS) {
      time += LOOK_MS;
      if (canEnd(loudness)) return time;
    }
  }
  return null;
}

describe("pauseFinder", () => {
  it("cuts half a second into the pause after a sentence", () => {
    expect(firstCut([[0.1, 3000], [0.001, 1000]])).toBe(3500);
  });

  it("does not cut in the short gaps between words", () => {
    expect(firstCut([[0.1, 2500], [0.001, 300], [0.1, 2500], [0.001, 300]])).toBeNull();
  });

  it("waits until a piece is two seconds long", () => {
    expect(firstCut([[0.1, 800], [0.001, 2000]])).toBe(2000);
  });

  it("still finds the pause with some noise in the room", () => {
    expect(firstCut([[0.1, 3000], [0.012, 1000]])).toBe(3500);
  });

  it("does not cut while nobody has said anything", () => {
    expect(firstCut([[0.002, 10_000]])).toBeNull();
  });
});
