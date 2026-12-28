import { describe, expect, it } from "vitest";
import type { BrandMap } from "./prompts/profile";
import { planOf } from "./steps";

describe("planOf", () => {
  const map = { next_steps: ["Price 1 painting", "Write 1 story", "Invite 10 people"] } as BrandMap;

  it("has every step open without marks", () => {
    expect(planOf(map).map(({ done }) => done)).toEqual([false, false, false]);
  });

  it("knows what is done, and which day did it", () => {
    const marks = { id: "a", language: "en-IN" as const, done: [{ step: "Write 1 story", day: 3 }, { step: "Price 1 painting" }], open: [], days: [3] };
    expect(planOf({ ...map, marks })).toEqual([
      { step: "Price 1 painting", done: true },
      { step: "Write 1 story", done: true, day: 3 },
      { step: "Invite 10 people", done: false },
    ]);
  });
});
