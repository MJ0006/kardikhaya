import { SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { chat, dictate, giveBack, spend, spendMore, tts } = vi.hoisted(() => ({
  chat: vi.fn(),
  dictate: vi.fn(),
  giveBack: vi.fn(),
  spend: vi.fn(),
  spendMore: vi.fn(),
  tts: vi.fn(),
}));
vi.mock("./spend", () => ({ giveBack, spend, spendMore }));
vi.mock("sarvamai", async (original) => ({
  ...(await original<typeof import("sarvamai")>()),
  SarvamAIClient: class {
    chat = { completionsV2: chat };
    dictate = { transcribe: dictate };
    textToSpeech = { convert: tts };
  },
}));

import { askJson, speak, transcribe } from "./sarvam";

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

  it("gives the price back when the app has no Sarvam credit left", async () => {
    const empty = new SarvamAIError({ statusCode: 402 });
    chat.mockRejectedValueOnce(empty);
    await expect(ask()).rejects.toBe(empty);
    expect(giveBack.mock.calls).toEqual([["user", "text", 0.15]]);
    dictate.mockRejectedValueOnce(empty);
    await expect(transcribe("user", new Blob([]), 4)).rejects.toBe(empty);
    expect(giveBack.mock.calls[1]).toEqual(["user", "transcribe", 0.04]);
  });

  it("keeps the price of a file that Sarvam cannot read, or rubbish would be free without end", async () => {
    for (const statusCode of [400, 413, 415, 422]) {
      dictate.mockRejectedValueOnce(new SarvamAIError({ statusCode }));
      await expect(transcribe("user", new Blob([]), 4)).rejects.toThrow();
    }
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("keeps the price when nobody knows whether Sarvam answered", async () => {
    dictate.mockRejectedValueOnce(new SarvamAITimeoutError("no answer"));
    await expect(transcribe("user", new Blob([]), 4)).rejects.toThrow();
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("pays a voice once, also when the other voice has to read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const empty = new SarvamAIError({ statusCode: 402 });
    tts.mockRejectedValueOnce(empty).mockResolvedValueOnce({ audios: ["aGk="] });
    expect((await speak("user", "hello", "en-IN", "new")).toString()).toBe("hi");
    expect(tts.mock.calls.map(([call]) => call.model)).toEqual(["new", "bulbul:v4-flash"]);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(giveBack).not.toHaveBeenCalled();
    tts.mockRejectedValue(empty);
    await expect(speak("user", "hello", "en-IN", "new")).rejects.toBe(empty);
    expect(giveBack.mock.calls).toEqual([["user", "speak", 0.01]]);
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
