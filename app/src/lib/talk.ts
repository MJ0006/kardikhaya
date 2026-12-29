import type { BrowserAudioInterface, ConversationAgent, InteractionConfig } from "@sarvam/voice-agents-sdk/browser";
import { patience } from "./patience";
import { errorMessages } from "./post";

// The coach speaks first. Without a sound from it for so long after the start, something is wrong.
const SILENT_MS = 20_000;
// Sarvam ends a talk after three minutes. This is only for a talk that forgets to end.
const MOST_MS = 200_000;
const SPEAKER_MS = 500;
// The coach makes pauses of up to half a second inside a sentence.
const PAUSE_MS = 700;

export type TalkState = "connecting" | "listening" | "speaking";

export type TalkOptions = {
  n: number;
  // The name that Sarvam keeps the talk under.
  talker: string;
  // The language of the lesson, by its English name.
  language: string;
  facts: Record<string, string>;
  onState: (state: TalkState) => void;
  // Comes exactly once. talk: the number of the talk, when one took place. error: a code of errorMessages, or "mic".
  onEnd: (end: { talk?: string; error?: string }) => void;
};

// While the coach waits, Sarvam goes on sending silent sound. In real talks a voice was far above this number, and the silence far below.
function isLoud(sound: Uint8Array<ArrayBuffer>): boolean {
  return new Int16Array(sound.buffer, 0, sound.length >> 1).some((height) => Math.abs(height) > 500);
}

// Starts a talk with the coach. Call it inside the tap, because phones allow sound and the microphone only then. Gives back the function that ends the talk.
export function startTalk({ n, talker, language, facts, onState, onEnd }: TalkOptions): () => void {
  let agent: ConversationAgent | undefined;
  let audio: BrowserAudioInterface | undefined;
  let mic: MediaStream | undefined;
  let lock: WakeLockSentinel | undefined;
  let silent: ReturnType<typeof setTimeout> | undefined;
  let most: ReturnType<typeof setTimeout> | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  let heard = false;
  let shown: TalkState | undefined;
  // Until when the phone plays what has come so far, and until when the coach speaks in it.
  let playsUntil = 0;
  let speaksUntil = 0;

  const show = (state: TalkState) => {
    if (ended || state === shown) return;
    shown = state;
    onState(state);
  };

  const end = (error?: string) => {
    if (ended) return;
    ended = true;
    clearTimeout(silent);
    clearTimeout(most);
    clearTimeout(quiet);
    document.removeEventListener("visibilitychange", stayAwake);
    const talk = agent?.getInteractionId();
    void agent?.stop().catch(() => {});
    // An end in the moment when the kit opens the microphone would leave it on.
    setTimeout(() => void audio?.stop().catch(() => {}), 1_000);
    mic?.getTracks().forEach((track) => track.stop());
    void lock?.release().catch(() => {});
    onEnd(error ? { talk, error } : { talk });
  };

  const stayAwake = async () => {
    if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      if (ended) void sentinel.release().catch(() => {});
      else lock = sentinel;
    } catch {
      // The talk works without it.
    }
  };

  // The end comes before the goodbye has been played.
  const endAfterSound = () => {
    if (ended) return;
    if (Date.now() < speaksUntil + SPEAKER_MS) setTimeout(endAfterSound, 100);
    else end();
  };

  const start = async () => {
    // Or the microphone hears the lesson that is read aloud.
    document.querySelectorAll("audio").forEach((other) => other.pause());
    show("connecting");
    try {
      // Asked before anything is paid. It stays on until the end, and with it an iPhone also plays sound that starts later.
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return end("mic");
    }
    if (ended) return mic.getTracks().forEach((track) => track.stop());
    void stayAwake();
    document.addEventListener("visibilitychange", stayAwake);

    const kit = await import("@sarvam/voice-agents-sdk/browser");
    if (ended) return;
    audio = new kit.BrowserAudioInterface(16_000);
    const listen = audio.start.bind(audio);
    const ready = patience();
    audio.start = (send) =>
      listen(async (sound) => {
        await Promise.all(ready(sound, Date.now() < speaksUntil).map((piece) => send(piece, piece.length / 2)));
      });
    agent = new kit.ConversationAgent({
      // The key stays on our server, which gives the kit an address for this one talk.
      apiKey: "none",
      baseUrl: `/api/day/${n}/coach/`,
      platform: "browser",
      config: {
        org_id: "own",
        workspace_id: "own",
        app_id: "own",
        interaction_type: kit.InteractionType.CALL,
        user_identifier: talker,
        user_identifier_type: "custom",
        input_sample_rate: 16_000,
        output_sample_rate: 16_000,
        agent_variables: facts,
        initial_language_name: language as InteractionConfig["initial_language_name"],
      },
      audioInterface: audio,
      audioCallback: async ({ audio_base64 }) => {
        if (!audio_base64) return;
        const sound = Uint8Array.from(atob(audio_base64), (letter) => letter.charCodeAt(0));
        // 16,000 samples a second with 2 bytes each.
        playsUntil = Math.max(playsUntil, Date.now()) + sound.length / 32;
        // The kit takes the silent sound for speaking, so it never said "listening".
        if (!isLoud(sound)) return;
        heard = true;
        speaksUntil = playsUntil;
        show("speaking");
        clearTimeout(quiet);
        quiet = setTimeout(() => show("listening"), speaksUntil - Date.now() + PAUSE_MS);
      },
      eventCallback: async ({ type }) => {
        if (type !== "server.event.user_interrupt") return;
        playsUntil = speaksUntil = 0;
        clearTimeout(quiet);
        show("listening");
      },
      endCallback: async () => endAfterSound(),
    });
    await agent.start();
    if (ended) return agent.stop();
    silent = setTimeout(() => {
      if (!heard) end("failed");
    }, SILENT_MS);
    most = setTimeout(endAfterSound, MOST_MS);
    await agent.waitForDisconnect();
    // The line can also break in the middle, without an end.
    if (heard) endAfterSound();
    else end("failed");
  };

  start().catch((error: unknown) => {
    // The kit puts the answer of our server into its message.
    const code = /"error":"(\w+)"/.exec(String(error))?.[1] ?? "failed";
    end(code in errorMessages ? code : "failed");
  });

  return () => end();
}
