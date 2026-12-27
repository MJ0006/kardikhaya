import { SarvamAI, SarvamAIClient, SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import { languages, type LanguageCode } from "./languages";
import { spend, spendMore } from "./spend";

let client: SarvamAIClient | undefined;

function getClient(): SarvamAIClient {
  if (!client) {
    client = new SarvamAIClient({
      apiSubscriptionKey: process.env.SARVAM_API_KEY,
      timeoutInSeconds: 60,
      maxRetries: 0,
    });
  }
  return client;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TEXT_RUPEES = 0.15;
// A text takes 1 to 10 seconds, but about one call in some hundreds never comes back.
const TEXT_TIMEOUT_S = 25;
const VOICE_RUPEES_PER_SECOND = 0.01;
const DOC_POLL_MS = 5_000;
const DOC_TIMEOUT_MS = 4 * 60 * 1_000;

type Shape = {
  type?: string;
  properties?: Record<string, Shape>;
  items?: Shape;
};

// A one-line example of the answer, built from its schema.
function exampleOf(schema: Shape): unknown {
  if (schema.type === "object") {
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([key, value]) => [key, exampleOf(value)]),
    );
  }
  if (schema.type === "array") return [exampleOf(schema.items ?? {})];
  return schema.type === "integer" ? 1 : "...";
}

export async function askJson<T>(
  userId: string | null,
  name: string,
  schema: Record<string, unknown>,
  messages: SarvamAI.ChatCompletionRequestMessage[],
): Promise<T> {
  const last = messages[messages.length - 1];
  const asked = [
    ...messages.slice(0, -1),
    {
      ...last,
      content: `${last.content}\n\nWrite every text in the language named in your instructions, in its own alphabet, unless a field asks for English or for their exact words. Answer with JSON on one line, with no line breaks or spaces between the parts, in exactly this shape: ${JSON.stringify(exampleOf(schema))}`,
    },
  ] as SarvamAI.ChatCompletionRequestMessage[];

  let paid = false;
  for (let attempt = 1; ; attempt++) {
    if (userId !== null && !paid) await spend(userId, "text", TEXT_RUPEES);
    paid = true;
    try {
      const res = await getClient().chat.completionsV2({
        model: "sarvam-105b",
        reasoning_effort: "none",
        max_tokens: 4000,
        temperature: 0.6,
        // The model sometimes starts a new line and then never stops writing blank space.
        stop: ["\n"],
        messages: asked,
        response_format: { type: "json_schema", json_schema: { name, schema, strict: true } },
      }, { timeoutInSeconds: TEXT_TIMEOUT_S });
      if (userId !== null && res.usage) {
        // Very long answers cost more than the usual price.
        const { prompt_tokens, completion_tokens } = res.usage;
        await spendMore(userId, "text", (prompt_tokens * 10 + completion_tokens * 25) / 1_000_000 - TEXT_RUPEES);
      }
      return JSON.parse(res.choices[0]?.message.content ?? "") as T;
    } catch (err) {
      if (attempt === 5) throw err;
      // The page waits 90 seconds, which is enough for three.
      if (err instanceof SarvamAITimeoutError && attempt < 3) continue;
      if (err instanceof SyntaxError) {
        // Sarvam bills a broken answer, but not a refused call.
        paid = false;
        continue;
      }
      if (err instanceof SarvamAIError && (err.statusCode === 429 || err.statusCode === 503)) {
        await sleep(5_000);
        continue;
      }
      throw err;
    }
  }
}

export async function decide(
  userId: string | null,
  state: string | Record<string, unknown> | unknown[],
  question: string,
  criteria: string[],
): Promise<{ score: number; probabilities: number[] }> {
  if (userId !== null) await spend(userId, "decide", 0.05);
  const res = await getClient().decisions.create({
    model: "sarvam-prism",
    state,
    questions: {
      q: {
        type: "score",
        instructions: question,
        criteria,
      },
    },
  });

  const answer = res.answers.q;
  if (!answer || answer.type !== "score") {
    throw new Error("Unexpected decision answer type");
  }

  return {
    score: answer.score,
    probabilities: criteria.map((_, i) => answer.probabilities[String(i)] ?? 0),
  };
}

const PRISM_RUPEES = 0.05;

// Many questions about the same thing in one call.
export async function judge(
  userId: string | null,
  state: Record<string, unknown>,
  questions: Record<string, SarvamAI.SystemOneQuestion>,
): Promise<Record<string, SarvamAI.SystemOneAnswer>> {
  if (userId !== null) await spend(userId, "decide", PRISM_RUPEES);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await getClient().decisions.create({ model: "sarvam-prism", state, questions });
      if (userId !== null) {
        await spendMore(userId, "decide", (res.usage.input_tokens * 4) / 1_000_000 - PRISM_RUPEES);
      }
      return res.answers;
    } catch (err) {
      const busy =
        err instanceof SarvamAIError && (err.statusCode === 429 || err.statusCode === 503);
      if (!busy || attempt === 5) throw err;
      await sleep(5_000);
    }
  }
}

// Gives the score of each question.
export async function decideAll(
  userId: string | null,
  state: Record<string, unknown>,
  questions: { question: string; criteria: string[] }[],
): Promise<number[]> {
  const answers = await judge(
    userId,
    state,
    Object.fromEntries(
      questions.map(({ question, criteria }, i) => [
        `q${i}`,
        { type: "score" as const, instructions: question, criteria },
      ]),
    ),
  );
  return questions.map((_, i) => {
    const answer = answers[`q${i}`];
    if (!answer || answer.type !== "score") {
      throw new Error("Unexpected decision answer type");
    }
    return answer.score;
  });
}

export async function seeImage(
  userId: string | null,
  bytes: Uint8Array,
  mimeType: string,
  question: string,
): Promise<string> {
  const dataUrl = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  if (userId !== null) await spend(userId, "image", 0.15);
  const res = await getClient().chat.completionsV2({
    model: "glm5.3-flash",
    max_tokens: 500,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: question },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });
  return res.choices[0]?.message.content ?? "";
}

export async function readDocument(
  userId: string | null,
  bytes: Uint8Array,
  filename: string,
): Promise<string> {
  const c = getClient();
  if (userId !== null) await spend(userId, "document", 10);
  const { job_id } = await c.docAi.parse({
    file: [{ data: Buffer.from(bytes), filename }],
    output_format: "json",
  });

  const deadline = Date.now() + DOC_TIMEOUT_MS;
  let completed = false;
  while (Date.now() < deadline) {
    await sleep(DOC_POLL_MS);
    const job = await c.docAi.getStatus(job_id);
    if (job.status === "completed" || job.status === "partially_completed") {
      completed = true;
      break;
    }
    if (job.status === "failed" || job.status === "rejected") {
      throw new Error(job.error?.message ?? `Document job ${job.status}`);
    }
  }
  if (!completed) {
    throw new Error(`Document job ${job_id} timed out after 4 minutes`);
  }

  const results = await c.docAi.getResults(job_id, { format: "json" });
  if (results.type !== "digitise") {
    throw new Error(`Unexpected document result type: ${results.type}`);
  }

  const lines: string[] = [];
  for (const doc of results.documents) {
    const pages = [...(doc.pages ?? [])].sort(
      (a, b) => (a.page_num ?? 0) - (b.page_num ?? 0),
    );
    for (const page of pages) {
      const blocks = [...(page.blocks ?? [])].sort(
        (a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0),
      );
      for (const block of blocks) {
        if (block.text) lines.push(block.text);
      }
    }
  }
  return lines.join("\n");
}

// People mix languages, so Dictate finds the language of each piece itself.
export async function transcribe(
  userId: string | null,
  file: SarvamAI.DictateRequest["file"],
  seconds: number,
): Promise<string> {
  if (userId !== null) await spend(userId, "transcribe", seconds * VOICE_RUPEES_PER_SECOND);
  const res = await getClient().dictate.transcribe({
    file,
    language_code: "auto",
    mode: "codemix",
  });
  // seconds is a guess from the size of the file. A strongly compressed file is much longer.
  if (userId !== null) {
    await spendMore(userId, "transcribe", (res.usage.audio_duration_s - seconds) * VOICE_RUPEES_PER_SECOND);
  }
  return res.text;
}

export async function speak(
  userId: string | null,
  text: string,
  code: LanguageCode,
): Promise<Buffer> {
  if (text.length > 2500) {
    throw new Error("Text exceeds 2,500 characters");
  }
  const lang = languages.find((l) => l.code === code);
  if (!lang) {
    throw new Error(`Unknown language code: ${code}`);
  }
  if (userId !== null) await spend(userId, "speak", text.length * 0.002);
  const res = await getClient().textToSpeech.convert({
    text,
    language_code: code,
    model: "bulbul:v4-flash",
    // Malayalam and Odia voices work at runtime but are not listed in sarvamai@1.1.25 types.
    speaker: lang.voice as SarvamAI.TextToSpeechSpeaker,
    output_audio_codec: "mp3",
  });
  if (!res.audios[0]) {
    throw new Error("No audio returned");
  }
  return Buffer.from(res.audios[0], "base64");
}

export async function speakAs(
  userId: string | null,
  refAudio: NonNullable<SarvamAI.VoiceCloningRequest["ref_audio"]>,
  text: string,
  code: LanguageCode,
): Promise<Buffer> {
  if (text.length > 1000) {
    throw new Error("Text exceeds 1,000 characters");
  }
  if (userId !== null) await spend(userId, "clone", text.length * 0.002);
  const res = await getClient().voiceCloning.convert({
    ref_audio: refAudio,
    text,
    language_code: code,
    output_audio_codec: "mp3",
  });
  return Buffer.from(res.audio_b64, "base64");
}

export async function translate(
  text: string,
  code: LanguageCode,
): Promise<string> {
  const res = await getClient().text.translate({
    input: text,
    source_language_code: "en-IN",
    target_language_code: code,
    model: "mayura:v1",
  });
  return res.translated_text;
}
