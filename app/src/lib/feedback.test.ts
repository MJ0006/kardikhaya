import { expect, it } from "vitest";
import { feedbackMessages, feedbackSchema, hasLabel, linksOf, nextStep, PHOTO_HEAD, plainPage, tidy, toFeedback, withoutPages, type Judged } from "./prompts/feedback";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";

const topic = { title: "A price", learn: "count hours", about: { name: "Paintings", for_whom: "a cafe", experience: "" } } as Topic;
const lesson = { paragraphs: ["", "Count.", "", "", ""], task: "Price 1 picture.", done_when: "" } as unknown as Lesson;
const as = (applied: Judged["applied"], more: Partial<Judged> = {}): Judged => ({ applied, stuck: false, bare: false, ...more });
const asks = (judged: Judged, own: string | null = null) =>
  feedbackMessages("English", topic, lesson, own, "I counted 6 hours.", judged)[1].content as string;
const three = { better_1: "Add a frame", better_2: "Sign it", better_3: "Ask Bina", next_1: "Rates", next_2: "Offers", next_3: "Prints" };

it("writes capital letters and full stops where they are missing", () => {
  expect(tidy("you counted. this helps")).toBe("You counted. This helps.");
  expect(tidy("आपने 3 फोटो लीं।")).toBe("आपने 3 फोटो लीं।");
});

it("lets the model quote only sentences that they really wrote", () => {
  const { properties } = feedbackSchema("English", as("yes"), "I counted the hours twice. I wrote 780 rupees on a paper.");
  expect(properties).toMatchObject({ seen: { enum: ["I counted the hours twice.", "I wrote 780 rupees on a paper."] } });
});

it("quotes a part when somebody writes without full stops", () => {
  const work = "i counted the hours and wrote the price ".repeat(20).trim();
  const { seen } = feedbackSchema("English", as("yes"), work).properties as { seen: { enum: string[] } };
  expect(seen.enum.every((part) => part.length <= 200 && work.includes(part))).toBe(true);
});

it("answers only when somebody asks or is stuck, so that nothing gets made up about empty words", () => {
  expect(Object.keys(feedbackSchema("English", as("no"), "Done.").properties)).toEqual(["first_step", "send"]);
  expect(Object.keys(feedbackSchema("English", as("no", { stuck: true }), "How?").properties)).toEqual(["reply", "send"]);
  expect(Object.keys(feedbackSchema("English", as("off topic", { stuck: true }), "How?").properties)).toEqual(["reply", "first_step", "send"]);
  expect(asks(as("no"))).not.toContain("- reply");
});

it("leads back to the task of the lesson when their own task belongs to something else", () => {
  expect(asks(as("yes"), "Ask the cafe.")).toContain("<task>\nAsk the cafe.");
  expect(asks(as("off topic"), "Watch a series.")).toContain("<task>\nPrice 1 picture.");
});

it("gives the next day the fix and the next skill, and nothing from work that was sent back", () => {
  const good = toFeedback({ seen: "I counted.", good: "It helps", ...three });
  expect(good).toEqual({ worked: "“I counted.” It helps.", fixes: ["Add a frame.", "Sign it.", "Ask Bina."], next: ["Rates.", "Offers.", "Prints."] });
  expect(nextStep({ sent: "", applied: "yes", fix: "Add a frame.", next_focus: "Rates." })).toBe("Add a frame. Rates.");
  expect(nextStep({ sent: "", applied: "no", fix: "Pick 1." })).toBeNull();
  expect(nextStep(null)).toBeNull();
});

it("describes a photo instead of quoting it, and says what it showed when the work is sent back", () => {
  const photo = `Here it is.\n\n${PHOTO_HEAD}\nPrice 780.`;
  expect(Object.keys(feedbackSchema("English", as("yes"), photo).properties)[0]).toBe("shown");
  expect(Object.keys(feedbackSchema("English", as("no"), photo).properties)).toEqual(["shown", "first_step", "send"]);
  expect(toFeedback({ shown: "Your photo shows 780", good: "It is clear.", ...three }).worked).toBe(
    "Your photo shows 780. It is clear.",
  );
});

it("compares with the interview only when somebody told about this before", () => {
  const told = ["You do not know how to ask a price."];
  expect(Object.keys(feedbackSchema("English", as("yes"), "I wrote 780.", told).properties)).toContain("compared");
  expect(Object.keys(feedbackSchema("English", as("yes"), "I wrote 780.").properties)).not.toContain("compared");
  expect(Object.keys(feedbackSchema("English", as("no"), "I wrote 780.", told).properties)).not.toContain("compared");
  expect(toFeedback({ seen: "I wrote 780.", good: "It helps", compared: "you had no price", ...three }).compared).toBe("You had no price.");
  expect(toFeedback({ seen: "I wrote 780.", good: "It helps", ...three })).not.toHaveProperty("compared");
});

it("reads a web page from its title on, without the signs of links and bold words", () => {
  expect(plainPage("[Skip](#a)\n| file |\n# My tool\nIt is **free** (see [Privacy](#p)). ![logo](x.png)")).toBe("# My tool\nIt is free (see Privacy). logo");
  expect(plainPage("No title, only words.")).toBe("No title, only words.");
});

it("opens the links in the text too, each one once, and five at most", () => {
  expect(linksOf("https://a.b/", "My apps: https://c.d/x, https://a.b and (https://e.f/y).")).toEqual(["https://a.b/", "https://c.d/x", "https://e.f/y"]);
  expect(linksOf(null, "I wrote 780 on a paper. http:// is no link.")).toEqual([]);
  expect(linksOf(null, null)).toEqual([]);
  expect(linksOf(null, Array.from({ length: 9 }, (_, i) => `https://a.b/${i}`).join(" "))).toHaveLength(5);
});

it("does not quote a bare address", () => {
  const seen = (work: string) => (feedbackSchema("English", as("yes"), work).properties as Record<string, { enum?: string[] }>).seen.enum;
  expect(seen("https://c.d/x\nI built these 3 apps for myself.")).toEqual(["I built these 3 apps for myself."]);
  expect(seen("https://c.d/x")).toEqual(["https://c.d/x"]);
});

it("leaves the method out next to a link that counts, because the praise took its steps for things that they had done", () => {
  const withLink = (judged: Judged) => feedbackMessages("English", topic, lesson, null, "Web page https://c.d/x:\nMy app", judged)[1].content;
  expect(withLink(as("yes"))).not.toContain("Count.");
  expect(withLink(as("no"))).toContain("Count.");
  expect(asks(as("yes"))).toContain("Count.");
});

it("finds a label of our own prompt in a text", () => {
  expect(hasLabel("Now <work> shows your price.")).toBe(true);
  expect(hasLabel("You wrote <div> and counted 6 < 9.")).toBe(false);
});

it("tells what a web page shows and never quotes it, because the website has words of its own", () => {
  const { properties } = feedbackSchema("English", as("yes"), "Here is my app.\n\nWeb page https://c.d/x:\nYou can’t perform that action at this time.");
  expect(properties).toHaveProperty("shown");
  expect(properties).not.toHaveProperty("seen");
});

it("says what was seen in a page that does not show the task", () => {
  expect(Object.keys(feedbackSchema("English", as("no"), "Web page https://a.b/c:\nWatercolour").properties)).toEqual(["shown", "first_step", "send"]);
  expect(Object.keys(feedbackSchema("English", as("no"), "I did nothing.").properties)).toEqual(["first_step", "send"]);
});

it("quotes a document without the line above it", () => {
  const { properties } = feedbackSchema("English", as("yes"), "Document sheet.pdf:\nI timed myself with the kitchen clock.");
  expect(properties).toMatchObject({ seen: { enum: ["I timed myself with the kitchen clock."] } });
});

it("asks what came out when somebody only says that it is done, and does not send them back to the first step", () => {
  expect(Object.keys(feedbackSchema("English", as("no", { bare: true }), "I priced 1 painting.").properties)).toEqual(["question_1", "question_2"]);
  expect(toFeedback({ question_1: "what price came out.", question_2: "How many hours?" })).toEqual({
    fixes: ["What price came out? How many hours?"],
    next: [],
  });
});

it("leaves web pages out when it looks for gaps, and keeps their own words, documents and photos", () => {
  const work = `Hi {Name}\n\nWeb page https://a.example/:\n# Kit\nAPI_KEY=<your-key>\n\nDocument letter.pdf:\nDear Asha\n\n${PHOTO_HEAD}\nTo: Rahul`;
  expect(withoutPages(work)).toBe(`Hi {Name}\n\nDocument letter.pdf:\nDear Asha\n\n${PHOTO_HEAD}\nTo: Rahul`);
  expect(withoutPages("Web page https://a.example/:\nHello [Your Name]")).toBe("");
});
