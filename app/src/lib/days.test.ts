import { describe, expect, it } from "vitest";
import { ideaList, isAccepted, keepLinks, verdict } from "./days";

describe("isAccepted", () => {
  it("returns false with no feedback", () => {
    expect(isAccepted({ feedback: null })).toBe(false);
    expect(isAccepted({})).toBe(false);
  });

  it("returns false when applied is no", () => {
    expect(isAccepted({ feedback: { applied: "no" } })).toBe(false);
  });

  it("returns true when applied is partly or yes", () => {
    expect(isAccepted({ feedback: { applied: "partly" } })).toBe(true);
    expect(isAccepted({ feedback: { applied: "yes" } })).toBe(true);
  });
});

describe("verdict", () => {
  it("returns the likelier of partly and yes at 0.69", () => {
    expect(verdict([0.69, 0.21, 0.1])).toBe("partly");
    expect(verdict([0.69, 0.1, 0.21])).toBe("yes");
  });

  it("returns no at 0.70", () => {
    expect(verdict([0.7, 0.2, 0.1])).toBe("no");
  });

  it("breaks a tie between partly and yes as yes", () => {
    expect(verdict([0.2, 0.4, 0.4])).toBe("yes");
  });
});

describe("keepLinks", () => {
  it("ignores 0, repeats, numbers too high, and caps at 3", () => {
    const results = [
      { title: "One" },
      { title: "Two" },
      { title: "Three" },
      { title: "Four" },
    ];
    expect(keepLinks([0, 2, 2, 99, 4, 1, 3], results)).toEqual([
      { title: "Two" },
      { title: "Four" },
      { title: "One" },
    ]);
  });
});

describe("ideaList", () => {
  it("returns ideas never used as any day topic, newest day first", () => {
    const days = [
      {
        day_number: 1,
        topic: { title: "Alpha" },
        ideas: [{ title: "Alpha" }, { title: "Beta" }],
      },
      {
        day_number: 2,
        topic: { title: "Gamma" },
        ideas: [{ title: "Gamma" }, { title: "Delta" }, { title: "Epsilon" }],
      },
      {
        day_number: 3,
        topic: { title: "Beta" },
        ideas: [{ title: "Zeta" }],
      },
    ];
    expect(ideaList(days)).toEqual([
      { title: "Zeta" },
      { title: "Delta" },
      { title: "Epsilon" },
    ]);
  });
});
