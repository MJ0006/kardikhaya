import { SarvamAIError } from "sarvamai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { chat, dictate, spend, spendMore } = vi.hoisted(() => ({
  chat: vi.fn(),
  dictate: vi.fn(),
  spend: vi.fn(),
  spendMore: vi.fn(),
}));
vi.mock("./spend", () => ({ spend, spendMore }));
vi.mock("sarvamai", async (original) => ({
  ...(await original<typeof import("sarvamai")>()),
  SarvamAIClient: class {
    chat = { completionsV2: chat };
    dictate = { transcribe: dictate };
  },
}));

import { askJson, transcribe } from "./sarvam";

const reply = (content: string, prompt_tokens = 3_000) => ({
  choices: [{ message: { content } }],
  usage: { prompt_tokens, completion_tokens: 800 },
});
const ask = () => askJson("user", "test", { type: "object" }, [{ role: "user", content: "x" }]);

beforeEach(() => vi.clearAllMocks());

describe("what a call costs the person", () => {
  it("takes nothing more for a call that Sarvam refused", async () => {
    vi.useFakeTimers();
    chat.mockRejectedValueOnce(new SarvamAIError({ statusCode: 429 })).mockResolvedValueOnce(reply("{}"));
    const answer = ask();
    await vi.advanceTimersByTimeAsync(5_000);
    vi.useRealTimers();
    expect(await answer).toEqual({});
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it("takes the price again for a broken answer", async () => {
    chat.mockResolvedValueOnce(reply("{")).mockResolvedValueOnce(reply("{}"));
    await ask();
    expect(spend).toHaveBeenCalledTimes(2);
  });

  it("adds the rest for a very long question", async () => {
    chat.mockResolvedValueOnce(reply("{}", 46_000));
    await ask();
    expect(spendMore.mock.calls[0][2]).toBeCloseTo(0.33);
  });

  it("counts the real length of a recording, not the size of the file", async () => {
    dictate.mockResolvedValueOnce({ text: "hello", usage: { audio_duration_s: 29 } });
    expect(await transcribe("user", new Blob([]), 4)).toBe("hello");
    expect(spend).toHaveBeenCalledWith("user", "transcribe", 0.04);
    expect(spendMore.mock.calls[0][2]).toBeCloseTo(0.25);
  });
});
