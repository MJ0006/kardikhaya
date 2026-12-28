import { describe, expect, it } from "vitest";
import { hasOldFacts, ideaList, isAccepted, verdict, withoutFacts } from "./days";
import { hasOtherLetters } from "./languages";
import { threeBest } from "./pick";
import { withProject, type Idea, type Topic } from "./prompts/ideas";
import { addsUp, isMixedUp, lessonMessages, lessonSchema, repeats, withSum, type Lesson } from "./prompts/lesson";
import { withEdits, type Profile } from "./prompts/profile";

describe("isAccepted", () => {
  it("returns false with no feedback", () => {
    expect(isAccepted({ feedback: null })).toBe(false);
    expect(isAccepted({})).toBe(false);
  });

  it("returns false when applied is no", () => {
    expect(isAccepted({ feedback: { applied: "no" } })).toBe(false);
    expect(isAccepted({ feedback: { applied: "waiting" } })).toBe(false);
  });

  it("returns true when applied is partly or yes", () => {
    expect(isAccepted({ feedback: { applied: "partly" } })).toBe(true);
    expect(isAccepted({ feedback: { applied: "yes" } })).toBe(true);
  });
});

describe("verdict", () => {
  it("sends empty words back, also when they sound finished", () => {
    expect(verdict(0.12, 0.14, 0.73)).toBe("no");
  });

  it("takes the likelier of partly and yes for real work, and yes when both are the same", () => {
    expect(verdict(0.69, 0.69, 0.18)).toBe("partly");
    expect(verdict(0.98, 0.05, 0.94)).toBe("yes");
    expect(verdict(0.98, 0.4, 0.4)).toBe("yes");
  });
});

describe("hasOtherLetters", () => {
  it("finds a word of another language", () => {
    expect(hasOtherLetters("తెలుగు", "మీరు ప్రతి ఉదయం खासी painting")).toBe(true);
    expect(hasOtherLetters("English", "Your blouse for the दुल्हन")).toBe(true);
  });

  it("allows English words, digits and the shared full stop", () => {
    expect(hasOtherLetters("বাংলা", "আপনি 1 painting আঁকুন। ₹500")).toBe(false);
    expect(hasOtherLetters("English", "Your price is ₹500.")).toBe(false);
  });
});

describe("the lesson", () => {
  const topic = {
    title: "A price for a blouse",
    learn: "count material and hours",
    search_phrase: "how to price a blouse",
    about: { name: "Shop", for_whom: "brides", experience: "40 blouses." },
  } as Topic;
  const profile = { summary: "", known: [], goal: "", phrases: [] } as unknown as Profile;

  it("cannot have gaps such as [number]", () => {
    const pattern = new RegExp(lessonSchema(topic).properties.example.pattern);
    expect(pattern.test("The blouse costs [number] rupees.")).toBe(false);
    expect(pattern.test("यह plain blouse ₹350 का है। Write it down.")).toBe(true);
  });

  it("only counts when it is about a price", () => {
    expect(lessonSchema(topic).required).toContain("sum");
    expect(lessonSchema({ ...topic, title: "sew a blouse", search_phrase: "sew a blouse" }).required).not.toContain("sum");
    expect(lessonSchema({ ...topic, title: "how to price an API", search_phrase: "ask 3 rival APIs" }).required).toContain("sum");
  });

  it("counts hours times the price of one, and has no room for zeros without end", () => {
    const learn = "count the hours and the paint";
    const pattern = new RegExp((lessonSchema({ ...topic, learn }).properties as { sum: { pattern: string } }).sum.pattern);
    expect(pattern.test("5 x 500 + 30 = 2530")).toBe(true);
    expect(pattern.test("15 + 3 = 18")).toBe(false);
    expect(pattern.test("10000000 x 5 + 30 = 50000030")).toBe(false);
  });

  // The model repeated such words to the reader: "You do not add other offers", "for example" in a Telugu sentence.
  it("is asked for without forbidding anything and without words to copy", () => {
    for (const other of [{}, { title: "sew a blouse", search_phrase: "sew a blouse" }]) {
      const asked = lessonMessages("Telugu", { ...topic, ...other }, profile, ["Count the hours."], null, false)[1].content as string;
      expect(asked).not.toMatch(/\b(never|do not|don't|must not|avoid|without)\b(?! numbers in front)|for example|such as/i);
    }
  });

  // Written last, the task asked for the whole method at once. Written first in a lesson about a price, the example added hours to money.
  it("starts with its task, and only a lesson about a price has it near the end", () => {
    expect(lessonSchema({ ...topic, title: "sew a blouse", search_phrase: "sew a blouse" }).required[0]).toBe("task");
    const order = lessonSchema(topic).required;
    expect(order.indexOf("task")).toBe(order.indexOf("steps") + 1);
  });
});

it("finds a lesson in the wrong language, or with a label of our own prompt", () => {
  const lesson = (text: string) => ({ paragraphs: [text], steps: [text], task: text, done_when: text });
  expect(isMixedUp("English", lesson("Write 1 post for the café."))).toBe(false);
  expect(isMixedUp("English", lesson("60000 deposit वाले case का post लिखो।"))).toBe(true);
  expect(isMixedUp("हिन्दी", lesson("आप 1 blouse का rate card बनाएं।"))).toBe(false);
  expect(isMixedUp("हिन्दी", lesson("Write 1 rate card."))).toBe(true);
  expect(isMixedUp("हिन्दी", lesson("कीमत समझाएं। made_of: material 250 रुपये।"))).toBe(true);
});

it("finds an example that only says the method once more", () => {
  const method = ["You find a bug. You fix it.", "You test the fix. You open a pull request."];
  expect(repeats("You find a bug. You fix it. You open a pull request.", method)).toBe(true);
  expect(repeats("Subject: a small fix. Hi Asha, the button was silent. You test the fix.", method)).toBe(false);
});

describe("the sum of a lesson about a price", () => {
  it("is counted again, and its result has to be in the example", () => {
    expect(addsUp("3 x 500 + 200 = 1700", "3 hours and 200 for the paint make 1,700.")).toBe(true);
    expect(addsUp("1500 - 300 = 1200", "1500 less 300 is 1200.")).toBe(true);
    expect(addsUp("100 + 300 + 200 = 700", "100, 300 and 200 make 700.")).toBe(false);
    expect(addsUp("1500 + 300 = 1800", "The price is 5400.")).toBe(false);
    expect(addsUp("1000 + 30 = 1030", "5 hours at 500 an hour and 30 for the paint make 1030.")).toBe(false);
  });

  it("follows the example when that leaves out a number", () => {
    expect(withSum("3 x 500 + 40 = 1540", "3 hours, and 40 for paint, make 1540.")).toBe(
      "3 hours, and 40 for paint, make 1540. 3 x 500 + 40 = 1540",
    );
    expect(withSum("1 x 1500 + 0 = 1500", "The price is 1,500.")).toBe("The price is 1,500.");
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

  it("does not bring back an idea whose title was changed with the language", () => {
    const topic = { title: "एक कीमत", first_title: "One price" };
    expect(ideaList([{ day_number: 1, topic, ideas: [{ title: "One price" }, { title: "Beta" }] }])).toEqual([
      { title: "Beta" },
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

it("takes wrong facts out of the ideas that were kept", () => {
  const idea = (title: string, gap: string, experience: string) =>
    ({ title, gap, about: { name: "Paintings", for_whom: "buyers", experience } }) as Topic;
  const good = "You sold 3 paintings.";
  const wrong = "You run a gallery.";
  const { ideas, topic } = withoutFacts(
    {
      ideas: [idea("a", good, `${good} ${wrong} You paint.`), idea("b", wrong, good)],
      topic: idea("c", good, wrong),
    },
    [wrong],
  );
  expect(ideas).toEqual([idea("a", good, `${good} You paint.`)]);
  expect(topic?.about.experience).toBe("");
  expect(withoutFacts({ ideas: null, topic: null }, [wrong])).toEqual({ ideas: null, topic: null });
});

it("knows when a fact was taken out after a lesson was written", () => {
  const lesson = (removed?: number) => ({ task: "Write a price.", removed }) as Lesson;
  expect(hasOldFacts(lesson(), undefined)).toBe(false);
  expect(hasOldFacts(lesson(1), ["I teach 6 children."])).toBe(false);
  expect(hasOldFacts(lesson(1), ["I teach 6 children.", "I am 60."])).toBe(true);
  // Lessons from before this was stored.
  expect(hasOldFacts(lesson(), ["I teach 6 children."])).toBe(true);
});
