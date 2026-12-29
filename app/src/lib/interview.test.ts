import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  basicsDone,
  fixedQuestions,
  next,
  nextNumber,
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
    // Long enough that no follow-up question is needed.
    answer: `A${n} `.repeat(200),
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
  it("has 4 basics, 1 open, and 4 direction questions for every language", () => {
    for (const { code } of languages) {
      expect(fixedQuestions.basics[code]).toHaveLength(4);
      expect(fixedQuestions.open[code]).toHaveLength(1);
      expect(fixedQuestions.direction[code]).toHaveLength(4);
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
      row(11, "direction"),
    ];
    expect(next(answers, ["baking"])).toBeNull();
  });

  describe("follow-up questions", () => {
    const short = { answer: "I repair fans." };

    it("asks one more question after a short answer, and only one", () => {
      const answers = [row(1, "basics", short)];
      const step = next(answers, []);
      expect(step).toMatchObject({ round: "basics", index: 0, follows: 1 });
      answers.push(row(2, "basics", { ...short, follows: 1 }));
      expect(next(answers, [])).toMatchObject({ round: "basics", index: 1 });
      expect(next(answers, [])).not.toHaveProperty("follows");
    });

    it("goes on after a skipped follow-up", () => {
      const answers = [
        row(1, "basics", short),
        row(2, "basics", { answer: null, skipped: true, follows: 1 }),
      ];
      expect(next(answers, [])).toMatchObject({ round: "basics", index: 1 });
    });

    it("asks at most two in a round, and none about interests", () => {
      const answers = [
        row(1, "basics", short),
        row(2, "basics", { follows: 1 }),
        row(3, "basics", short),
        row(4, "basics", { follows: 3 }),
        row(5, "basics", short),
      ];
      expect(next(answers, [])).toMatchObject({ round: "basics", index: 3 });
      expect(next(answers, [])).not.toHaveProperty("follows");
      const interests = [...fourBasics().slice(0, 3), row(4, "basics", short)];
      expect(next(interests, [])).not.toHaveProperty("follows");
    });

    it("helps the memory twice when little was told about the work", () => {
      const answers = [...fourBasics(), row(5, "open", short)];
      expect(next(answers, [])).toMatchObject({ round: "open", follows: 5 });
      answers.push(row(6, "open", { ...short, follows: 5 }));
      expect(next(answers, [])).toMatchObject({ round: "open", follows: 6 });
      answers.push(row(7, "open", { ...short, follows: 6 }));
      expect(next(answers, [])).toMatchObject({ round: "weak" });
    });

    it("gives a thin depth answer a second chance, but not an empty one", () => {
      const thin = { topic: "baking", level: 2, ...short };
      const start = [
        ...fourBasics(),
        row(5, "depth", { topic: "baking", level: 1, depth: 1 }),
      ];
      const second = [...start, row(6, "depth", { ...thin, depth: 1 })];
      expect(next(second, ["baking"])).toMatchObject({
        round: "depth",
        topic: "baking",
        level: 2,
        follows: 6,
      });
      second.push(row(7, "depth", { ...thin, depth: 2, follows: 6 }));
      expect(next(second, ["baking"])).toMatchObject({ round: "depth", level: 3 });
      const none = [...start, row(6, "depth", { ...thin, depth: 0 })];
      expect(next(none, ["baking"])).toMatchObject({ round: "open" });
    });

    it("asks nothing more after the brand question", () => {
      const answers = [
        ...fourBasics(),
        row(5, "open"),
        row(6, "weak"),
        row(7, "direction"),
        row(8, "direction", short),
      ];
      expect(next(answers, [])).toMatchObject({ round: "direction", index: 2 });
      expect(next(answers, [])).not.toHaveProperty("follows");
    });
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
  const fixed = { topic: null, level: null, follows: null };

  it("returns question 1 in Hindi for a new user with hi-IN", () => {
    expect(openQuestion([], null, "hi-IN")).toEqual({
      ...fixed,
      n: 1,
      round: "basics",
      question: fixedQuestions.basics["hi-IN"][0],
    });
  });

  it("returns n 3 after two answers", () => {
    const answers = [row(1, "basics"), row(2, "basics")];
    expect(openQuestion(answers, null, "en-IN")).toEqual({
      ...fixed,
      n: 3,
      round: "basics",
      question: fixedQuestions.basics["en-IN"][2],
    });
  });

  it("says when the AI has to write the next question", () => {
    // The topics after round 1, a depth question, a follow-up, the weak points.
    expect(openQuestion(fourBasics(), null, "en-IN")).toBe("write");
    expect(openQuestion(fourBasics(), ["baking"], "en-IN")).toBe("write");
    expect(openQuestion([row(1, "basics", { answer: "Fans." })], null, "en-IN")).toBe("write");
    expect(openQuestion([...fourBasics(), row(5, "open")], [], "en-IN")).toBe("write");
  });

  it("returns a stored question that has no answer yet", () => {
    const stored = row(5, "depth", { topic: "baking", level: 1, answer: null });
    expect(openQuestion([...fourBasics(), stored], ["baking"], "en-IN")).toEqual({
      n: 5,
      round: "depth",
      topic: "baking",
      level: 1,
      question: "Q5",
      follows: null,
    });
  });

  it("returns null when the interview is finished", () => {
    const answers = [
      ...fourBasics(),
      row(5, "open"),
      row(6, "weak"),
      ...[7, 8, 9, 10].map((n) => row(n, "direction")),
    ];
    expect(openQuestion(answers, [], "en-IN")).toBeNull();
  });
});

describe("basicsDone", () => {
  it("needs all four questions of round 1, without counting the follow-ups", () => {
    const three = fourBasics().slice(0, 3);
    expect(basicsDone([...three, row(4, "basics", { follows: 3 })])).toBe(false);
    expect(basicsDone([...three, row(4, "basics", { answer: null })])).toBe(false);
    expect(basicsDone(fourBasics())).toBe(true);
  });
});

describe("links and files of their own", () => {
  const material = row(1001, "basics", { follows: 1, topic: "https://shop.example/", answer: "I sell." });
  const topics = ["prices"];

  it("changes neither the next question nor its number", () => {
    const steps = [
      fourBasics(),
      [...fourBasics(), row(5, "depth", { topic: "prices", level: 1, depth: 0 })],
      [...fourBasics(), row(5, "depth", { topic: "prices", level: 1, depth: 0 }), row(6, "open")],
      // A short answer gets a follow-up question.
      [...fourBasics(), row(5, "depth", { topic: "prices", level: 1, depth: 0 }), row(6, "open", { answer: "I sew." })],
    ];
    for (const answers of steps) {
      expect(next([...answers, material], topics)).toEqual(next(answers, topics));
      expect(openQuestion([...answers, material], topics, "en-IN")).toEqual(openQuestion(answers, topics, "en-IN"));
      expect(nextNumber([...answers, material])).toBe(answers.length + 1);
    }
    expect(nextNumber([])).toBe(1);
  });

  it("is no answer of the first round", () => {
    expect(basicsDone([...fourBasics().slice(0, 3), material])).toBe(false);
  });
});
