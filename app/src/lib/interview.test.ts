import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  fixedQuestions,
  next,
  openQuestion,
  type Answer,
  type Round,
} from "./interview";
import { languages } from "./languages";

function row(
  n: number,
  round: Round,
  overrides: Partial<Answer> = {},
): Answer {
  return {
    n,
    round,
    topic: null,
    level: null,
    question: `Q${n}`,
    answer: `A${n}`,
    notes: null,
    skipped: false,
    depth: null,
    ...overrides,
  };
}

function fourBasics(): Answer[] {
  return [1, 2, 3, 4].map((n) => row(n, "basics"));
}

describe("fixedQuestions", () => {
  it("has 4 basics, 1 open, and 3 direction questions for every language", () => {
    for (const { code } of languages) {
      expect(fixedQuestions.basics[code]).toHaveLength(4);
      expect(fixedQuestions.open[code]).toHaveLength(1);
      expect(fixedQuestions.direction[code]).toHaveLength(3);
      for (const q of [
        ...fixedQuestions.basics[code],
        ...fixedQuestions.open[code],
        ...fixedQuestions.direction[code],
      ]) {
        expect(q.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe("next", () => {
  it("starts a new user on basics index 0", () => {
    expect(next([], [])).toEqual({
      round: "basics",
      topic: null,
      level: null,
      index: 0,
    });
  });

  it("returns the first unanswered row", () => {
    const unanswered = row(2, "basics", { answer: null, skipped: false });
    const answers = [row(1, "basics"), unanswered, row(3, "basics")];
    expect(next(answers, [])).toBe(unanswered);
  });

  it("advances depth from level 1 to level 2 when depth is enough", () => {
    const answers = [
      ...fourBasics(),
      row(5, "depth", { topic: "baking", level: 1, depth: 1 }),
    ];
    expect(next(answers, ["baking", "pricing"])).toEqual({
      round: "depth",
      topic: "baking",
      level: 2,
      index: 1,
    });
  });

  it("moves to the next topic when depth is not enough", () => {
    const answers = [
      ...fourBasics(),
      row(5, "depth", { topic: "baking", level: 1, depth: 0 }),
    ];
    expect(next(answers, ["baking", "pricing"])).toEqual({
      round: "depth",
      topic: "pricing",
      level: 1,
      index: 1,
    });
  });

  it("moves to the next topic after a skip", () => {
    const answers = [
      ...fourBasics(),
      row(5, "depth", {
        topic: "baking",
        level: 1,
        answer: null,
        skipped: true,
        depth: 3,
      }),
    ];
    expect(next(answers, ["baking", "pricing"])).toEqual({
      round: "depth",
      topic: "pricing",
      level: 1,
      index: 1,
    });
  });

  it("moves past a topic after level 3", () => {
    const answers = [
      ...fourBasics(),
      row(5, "depth", { topic: "baking", level: 1, depth: 2 }),
      row(6, "depth", { topic: "baking", level: 2, depth: 2 }),
      row(7, "depth", { topic: "baking", level: 3, depth: 3 }),
    ];
    expect(next(answers, ["baking"])).toEqual({
      round: "open",
      topic: null,
      level: null,
      index: 0,
    });
  });

  it("skips depth when there are no topics", () => {
    expect(next(fourBasics(), [])).toEqual({
      round: "open",
      topic: null,
      level: null,
      index: 0,
    });
  });

  it("moves from finished weak rows to direction index 0", () => {
    const answers = [
      ...fourBasics(),
      row(5, "open"),
      row(6, "weak"),
      row(7, "weak"),
    ];
    expect(next(answers, [])).toEqual({
      round: "direction",
      topic: null,
      level: null,
      index: 0,
    });
  });

  it("returns null when everything is finished", () => {
    const answers = [
      ...fourBasics(),
      row(5, "depth", { topic: "baking", level: 1, depth: 0 }),
      row(6, "open"),
      row(7, "weak"),
      row(8, "direction"),
      row(9, "direction"),
      row(10, "direction"),
    ];
    expect(next(answers, ["baking"])).toBeNull();
  });

  it("returns null for both invented people files", () => {
    for (const file of ["asha.json", "daniel.json"]) {
      const fullPath = path.resolve(
        __dirname,
        "../../scripts/people",
        file,
      );
      const person = JSON.parse(readFileSync(fullPath, "utf8")) as {
        topics: string[];
        answers: Answer[];
      };
      expect(next(person.answers, person.topics)).toBeNull();
    }
  });
});

describe("openQuestion", () => {
  it("returns question 1 in Hindi for a new user with hi-IN", () => {
    expect(openQuestion([], "hi-IN")).toEqual({
      n: 1,
      round: "basics",
      topic: null,
      level: null,
      question: fixedQuestions.basics["hi-IN"][0],
    });
  });

  it("returns n 3 after two answers", () => {
    const answers = [row(1, "basics"), row(2, "basics")];
    expect(openQuestion(answers, "en-IN")).toEqual({
      n: 3,
      round: "basics",
      topic: null,
      level: null,
      question: fixedQuestions.basics["en-IN"][2],
    });
  });

  it("returns null after four answers", () => {
    expect(openQuestion(fourBasics(), "en-IN")).toBeNull();
  });
});
