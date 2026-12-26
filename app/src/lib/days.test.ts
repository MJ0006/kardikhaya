import { describe, expect, it } from "vitest";
import { ideaList, isAccepted, verdict } from "./days";
import { threeBest } from "./pick";
import { withProject, type Idea } from "./prompts/ideas";
import { lessonSchema } from "./prompts/lesson";
import { withEdits, type Profile } from "./prompts/profile";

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

describe("the lesson", () => {
  it("cannot have gaps such as [number]", () => {
    const pattern = new RegExp(lessonSchema.properties.paragraphs.items.pattern);
    expect(pattern.test("The blouse costs [number] rupees.")).toBe(false);
    expect(pattern.test("यह plain blouse ₹350 का है। Write it down.")).toBe(true);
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

describe("withProject", () => {
  const blog = { name: "Blog", for_whom: "freelancers", experience: "2 reviews." };
  const shop = { name: "Shop", for_whom: "brides", experience: "40 blouses." };

  it("copies the project that the idea names", () => {
    const idea = { project: "Shop, for brides" } as Idea;
    expect(withProject(idea, [blog, shop]).about).toEqual(shop);
  });

  it("takes the first project when the name is unknown", () => {
    const idea = { project: "Old name, for nobody" } as Idea;
    expect(withProject(idea, [blog, shop]).about).toEqual(blog);
  });
});

describe("withEdits", () => {
  it("lets the person's own words win, and keeps the rest", () => {
    const profile = { goal: "Sell more", skill_focus: "Tailoring" } as Profile;
    expect(
      withEdits(profile, { skill_edit: null, goal_edit: "Teach 10 women" }),
    ).toEqual({ goal: "Teach 10 women", skill_focus: "Tailoring" });
  });
});

describe("threeBest", () => {
  it("puts tasks behind skills, and what failed or was already learned last, without changing the order otherwise", () => {
    const ideas = ["task", "failed", "learned", "first", "second", "third"];
    const scores = [0, 0, 0.5, 1.8, 0, 2, 0, 1.9, 2, 0, 0, 1.5, 0.2, 1, 1.2, 0, 0, 2];
    expect(threeBest(ideas, scores)).toEqual(["first", "second", "third"]);
    expect(threeBest(ideas.slice(0, 4), scores)).toEqual(["first", "task", "failed"]);
  });
});
