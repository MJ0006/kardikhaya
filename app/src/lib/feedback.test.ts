import { expect, it } from "vitest";
import { feedbackMessages, feedbackSchema, nextStep, PHOTO_HEAD, tidy, toFeedback, type Judged } from "./prompts/feedback";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";

const topic = { title: "A price", learn: "count hours", about: { name: "Paintings", for_whom: "a cafe", experience: "" } } as Topic;
const lesson = { paragraphs: ["", "Count.", "", "", ""], task: "Price 1 picture.", done_when: "" } as unknown as Lesson;
const asks = (judged: Judged, own: string | null = null) =>
  feedbackMessages("English", topic, lesson, own, "I counted 6 hours.", judged)[1].content as string;

it("writes capital letters and full stops where they are missing", () => {
  expect(tidy("you counted. this helps")).toBe("You counted. This helps.");
  expect(tidy("आपने 3 फोटो लीं।")).toBe("आपने 3 फोटो लीं।");
});

it("lets the model quote only sentences that they really wrote", () => {
  const { properties } = feedbackSchema({ applied: "yes", stuck: false }, "I counted the hours twice. I wrote 780 rupees on a paper.");
  expect(properties).toMatchObject({ seen: { enum: ["I counted the hours twice.", "I wrote 780 rupees on a paper."] } });
});

it("quotes a part when somebody writes without full stops", () => {
  const work = "i counted the hours and wrote the price ".repeat(20).trim();
  const { seen } = feedbackSchema({ applied: "yes", stuck: false }, work).properties as { seen: { enum: string[] } };
  expect(seen.enum.every((part) => part.length <= 200 && work.includes(part))).toBe(true);
});

it("answers only when somebody asks or is stuck, so that nothing gets made up about empty words", () => {
  expect(Object.keys(feedbackSchema({ applied: "no", stuck: false }, "Done.").properties)).toEqual(["first_step", "send"]);
  expect(Object.keys(feedbackSchema({ applied: "no", stuck: true }, "How?").properties)).toEqual(["reply", "first_step", "send"]);
  expect(asks({ applied: "no", stuck: false })).not.toContain("- reply");
});

it("leads back to the task of the lesson when their own task belongs to something else", () => {
  expect(asks({ applied: "yes", stuck: false }, "Ask the cafe.")).toContain("<task>\nAsk the cafe.");
  expect(asks({ applied: "off topic", stuck: false }, "Watch a series.")).toContain("<task>\nPrice 1 picture.");
});

it("gives the next day the fix and the next skill, and nothing from work that was sent back", () => {
  const good = toFeedback({ seen: "I counted.", good: "It helps", weak: "No price", better: "Add it", next_focus: "Rates" });
  expect(good).toEqual({ worked: "“I counted.” It helps.", fix: "No price. Add it.", next_focus: "Rates." });
  expect(nextStep({ sent: "", applied: "yes", ...good })).toBe("No price. Add it. Rates.");
  expect(nextStep({ sent: "", applied: "no", fix: "Pick 1." })).toBeNull();
  expect(nextStep(null)).toBeNull();
});

it("describes a photo instead of quoting it, and says what it showed when the work is sent back", () => {
  const photo = `Here it is.\n\n${PHOTO_HEAD}\nPrice 780.`;
  expect(Object.keys(feedbackSchema({ applied: "yes", stuck: false }, photo).properties)[0]).toBe("shown");
  expect(Object.keys(feedbackSchema({ applied: "no", stuck: false }, photo).properties)).toEqual(["shown", "first_step", "send"]);
  expect(toFeedback({ shown: "Your photo shows 780", good: "It is clear.", weak: "a.", better: "b.", next_focus: "c." }).worked).toBe(
    "Your photo shows 780. It is clear.",
  );
});

it("quotes a document without the line above it", () => {
  const { properties } = feedbackSchema({ applied: "yes", stuck: false }, "Document sheet.pdf:\nI timed myself with the kitchen clock.");
  expect(properties).toMatchObject({ seen: { enum: ["I timed myself with the kitchen clock."] } });
});
