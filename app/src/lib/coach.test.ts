import { SarvamAIError } from "sarvamai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { askJson } = vi.hoisted(() => ({ askJson: vi.fn() }));
vi.mock("./sarvam", () => ({ askJson }));
vi.mock("./supabase/server", () => ({ getUserId: vi.fn() }));

import { coachFacts, isTalkOf, talkAddress, talkLines, whatTheyLearned } from "./coach";
import { HttpError } from "./http";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const net = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", net);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("coachFacts", () => {
  const lesson = { paragraphs: ["Old.", "Text."], steps: ["Write it", "Send it"], task: "Send 1 offer", done_when: "It is sent" } as Lesson;
  const topic = { title: "Offers" } as Topic;

  it("numbers the steps and reads a lesson without parts", () => {
    expect(coachFacts(topic, lesson)).toEqual({
      topic: "Offers",
      task: "Send 1 offer.",
      done_when: "It is sent",
      steps: "1. Write it 2. Send it",
      lesson: "Old. Text.",
    });
  });

  it("adds no second full stop to the task", () => {
    for (const task of ["Write it.", "इसे लिखें।", "Ready?"]) expect(coachFacts(topic, { ...lesson, task }).task).toBe(task);
  });

  it("takes the parts when there are some", () => {
    const parts = [{ title: "Price", teach: "Count hours." }] as Lesson["parts"];
    expect(coachFacts(topic, { ...lesson, parts }).lesson).toBe("Price: Count hours.");
  });
});

describe("isTalkOf", () => {
  // A real talk of 28 December, by the person "test".
  const talk = "20261228/9f86d081-22:02:57-aw11ef2a";

  it("knows the talks of a person", () => expect(isTalkOf(talk, "test")).toBe(true));
  it("refuses the talks of others", () => expect(isTalkOf(talk, "test-1")).toBe(false));
  it("refuses what could lead to another address", () => {
    for (const bad of [`${talk}/../x`, `${talk}?a=1`, `../${talk}`, "", `${talk}\n`]) {
      expect(isTalkOf(bad, "test")).toBe(false);
    }
  });
});

describe("talkAddress", () => {
  const good = { url: "wss://talk", reference_id: "r", secret: "x" };

  it("waits for a free place, and gives only what the browser needs", async () => {
    net.mockResolvedValueOnce(answer(429)).mockResolvedValueOnce(answer(200, good));
    const address = talkAddress();
    await vi.runAllTimersAsync();
    expect(await address).toEqual({ url: "wss://talk", reference_id: "r" });
    expect(net).toHaveBeenCalledTimes(2);
  });

  it("says busy when no place gets free", async () => {
    net.mockImplementation(async () => answer(429));
    const error = talkAddress().catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await error).toBeInstanceOf(HttpError);
    expect(((await error) as HttpError).status).toBe(503);
  });

  it("passes on that the credit is used up, at once", async () => {
    net.mockResolvedValueOnce(answer(402));
    const error = await talkAddress().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SarvamAIError);
    expect((error as SarvamAIError).statusCode).toBe(402);
    expect(net).toHaveBeenCalledTimes(1);
  });
});

describe("talkLines", () => {
  it("waits until Sarvam has the words", async () => {
    const messages = [{ role: "assistant", content: "Hello" }];
    net.mockResolvedValueOnce(answer(200, { messages: [] })).mockResolvedValueOnce(answer(200, { messages }));
    const lines = talkLines("20261228/9f86d081-22:02:57-aw11ef2a");
    await vi.runAllTimersAsync();
    expect(await lines).toEqual(messages);
  });
});

describe("whatTheyLearned", () => {
  const lines = [
    { role: "assistant", content: "Have you done it?" },
    { role: "user", content: "yes madam" },
    { role: "tool", content: "end" },
    { role: "assistant", content: "What did you learn?" },
    { role: "user", content: " my hours have a price " },
    { role: "user", content: "" },
    { role: "user", content: "my time is not free" },
  ];

  it("keeps their own words", async () => {
    askJson.mockResolvedValue({ numbers: [3, 2, 2, 0, 9] });
    expect(await whatTheyLearned("u", lines)).toBe("my hours have a price my time is not free");
    const asked = askJson.mock.calls[0][3][1].content as string;
    expect(asked).toContain("[2] Person: my hours have a price");
    expect(asked).not.toContain("Coach: end");
  });

  it("is null when no answer says it", async () => {
    askJson.mockResolvedValue({ numbers: [] });
    expect(await whatTheyLearned("u", lines)).toBeNull();
  });

  it("asks nobody when the person said nothing", async () => {
    expect(await whatTheyLearned("u", lines.slice(0, 1))).toBeNull();
    expect(askJson).not.toHaveBeenCalled();
  });
});
