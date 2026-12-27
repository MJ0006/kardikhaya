import { expect, it } from "vitest";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import type { Profile } from "./prompts/profile";
import { factsFromSentences, withLesson, type SavedProfile } from "./saved";

it("keeps the lesson of each language", () => {
  const topic = { title: "Ask a price" } as Topic;
  const lesson = { task: "Write a price.", language: "en-IN" } as Lesson;
  const hindi = { topic, lesson: { ...lesson, language: "hi-IN" } as Lesson, resources: [] };
  const day = { day_number: 1, topic, lesson, resources: null, versions: { "hi-IN": hindi } };
  expect(withLesson(day)).toEqual({ "hi-IN": hindi, "en-IN": { topic, lesson, resources: [] } });
  // Nothing to keep yet.
  expect(withLesson({ ...day, topic: null, lesson: null, versions: null })).toBeNull();
});

it("finds a wrong fact in the profiles of the other languages by its sentence", () => {
  const saved = (facts: string[], said?: string[]): SavedProfile => ({
    profile: { facts, said } as Profile,
    ideas: null,
    questions: [],
    told: 3,
  });
  const versions = {
    "en-IN": saved(["You teach 6 children.", "You paint."], ["I teach 6 children.\nOn Sundays.", "I paint."]),
    "hi-IN": saved(["आप सिखाती हैं।"]),
    "te-IN": { ideas: null, questions: [], told: 0 },
  };
  expect(factsFromSentences(versions, ["I teach 6 children."])).toEqual(["You teach 6 children."]);
  expect(factsFromSentences(null, ["I paint."])).toEqual([]);
});
