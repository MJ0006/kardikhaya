import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  askJson,
  decide,
  readDocument,
  seeImage,
  speak,
  speakAs,
  transcribe,
  translate,
} from "../src/lib/sarvam";
import { readPage, search } from "../src/lib/treg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_CONCURRENCY = 4;

let active = 0;
const waiters: (() => void)[] = [];
let failed = false;

async function withLimit<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiters.shift()?.();
  }
}

function preview(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 100);
}

function formatError(err: unknown): string {
  const status =
    typeof err === "object" && err !== null && "statusCode" in err
      ? (err as { statusCode?: unknown }).statusCode
      : undefined;
  const message = err instanceof Error ? err.message : String(err);
  return preview(status !== undefined ? `[${status}] ${message}` : message);
}

function printLine(
  status: "OK" | "FAIL" | "SKIP",
  name: string,
  seconds: number,
  detail: string,
) {
  console.log(`${status} ${name} ${seconds.toFixed(1)}s ${preview(detail)}`);
}

async function runCheck<T>(
  name: string,
  fn: () => Promise<T>,
  summarize: (value: T) => string,
): Promise<T | undefined> {
  let start = Date.now();
  try {
    const value = await withLimit(() => {
      start = Date.now();
      return fn();
    });
    printLine("OK", name, (Date.now() - start) / 1000, summarize(value));
    return value;
  } catch (err) {
    failed = true;
    printLine("FAIL", name, (Date.now() - start) / 1000, formatError(err));
    return undefined;
  }
}

function failCheck(name: string, reason: string) {
  failed = true;
  printLine("FAIL", name, 0, reason);
}

async function main() {
  const docTask = runCheck(
    "readDocument",
    async () => {
      const bytes = await readFile(path.join(__dirname, "samples", "check.pdf"));
      return readDocument(null, bytes, "check.pdf", 1);
    },
    (text) => text,
  );

  const speechChain = (async () => {
    const audio = await runCheck(
      "speak",
      () =>
        speak(
          null,
          "Learning a new skill works best when you practice one small step each day. Pick a simple task, finish it with focus, and notice one thing you can improve tomorrow morning.",
          "en-IN",
        ),
      (buf) => `${buf.length} bytes`,
    );

    if (!audio) {
      failCheck("transcribe", "skipped because speak failed");
      failCheck("speakAs", "skipped because speak failed");
      return;
    }

    const refFile = {
      data: audio,
      filename: "check.mp3",
      contentType: "audio/mpeg",
    };

    await Promise.all([
      runCheck(
        "transcribe",
        () => transcribe(null, refFile, 5),
        (text) => text,
      ),
      runCheck(
        "speakAs",
        () => speakAs(null, refFile, "Great work finishing your first practice today.", "en-IN"),
        (buf) => `${buf.length} bytes`,
      ),
    ]);
  })();

  const smallTask = runCheck(
    "askJson",
    () =>
      askJson<{ topic: string; minutes: number }>(
        null,
        "small_topic",
        {
          type: "object",
          properties: {
            topic: { type: "string" },
            minutes: { type: "integer" },
          },
          required: ["topic", "minutes"],
          additionalProperties: false,
        },
        [{ role: "user", content: "Suggest one beginner cooking topic and minutes." }],
      ),
    (r) => JSON.stringify(r),
  );

  const fullTask = runCheck(
    "askJson-full",
    () =>
      askJson<{ text: string; steps: string[] }>(
        null,
        "full_lesson",
        {
          type: "object",
          properties: {
            text: { type: "string" },
            steps: { type: "array", items: { type: "string" } },
          },
          required: ["text", "steps"],
          additionalProperties: false,
        },
        [
          {
            role: "user",
            content:
              "Write a beginner lesson about making crisp dosa batter. Put about 250 words in text and exactly 4 practical steps in steps.",
          },
        ],
      ),
    (r) => {
      const words = r.text.trim().split(/\s+/).filter(Boolean).length;
      return `${words} words, ${r.steps.length} steps: ${r.text}`;
    },
  );

  const decideTask = runCheck(
    "decide",
    () =>
      decide(
        null,
        "Task: Cook one plain dosa and note if it stuck. Report: I did it. I greased the pan, poured one ladle of batter, cooked it until golden, and noted it did not stick.",
        "Was the task applied?",
        ["did not apply", "partly", "fully"],
      ),
    (r) =>
      `score=${r.score.toFixed(2)} p=[${r.probabilities.map((p) => p.toFixed(3)).join(", ")}]`,
  );

  const imageTask = runCheck(
    "seeImage",
    async () => {
      const bytes = await readFile(path.join(__dirname, "samples", "check.png"));
      return seeImage(null, bytes, "image/png", "What is in this picture?");
    },
    (text) => text,
  );

  const translateTask = runCheck(
    "translate",
    () => translate("Learn one thing and use it today.", "hi-IN"),
    (text) => text,
  );

  const tregChain = (async () => {
    if (!process.env.TREG_TOKEN) {
      printLine("SKIP", "search", 0, "TREG_TOKEN is empty");
      printLine("SKIP", "readPage", 0, "TREG_TOKEN is empty");
      return;
    }

    const results = await runCheck(
      "search",
      async () => {
        const items = await search(null, "beginner dosa batter tips");
        if (items.length === 0) {
          throw new Error("0 links returned");
        }
        return items;
      },
      (items) => `${items.length} links: ${items[0].url}`,
    );

    if (!results) {
      failCheck("readPage", "skipped because search failed");
      return;
    }

    await runCheck(
      "readPage",
      async () => {
        const text = await readPage(null, results[0].url);
        if (text === null) {
          throw new Error("returned null");
        }
        return text;
      },
      (text) => `length=${text.length} ${text}`,
    );
  })();

  await Promise.all([
    smallTask,
    fullTask,
    decideTask,
    imageTask,
    docTask,
    speechChain,
    translateTask,
    tregChain,
  ]);

  if (failed) {
    process.exitCode = 1;
  }
}

main();
