import { SarvamAI, SarvamAIClient, SarvamAIError } from "sarvamai";
import { languages, type LanguageCode } from "./languages";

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

const DOC_POLL_MS = 5_000;
const DOC_TIMEOUT_MS = 4 * 60 * 1_000;

export async function askJson<T>(
  name: string,
  schema: Record<string, unknown>,
  messages: SarvamAI.ChatCompletionRequestMessage[],
): Promise<T> {
  let currentMessages = messages;

  for (let attempt = 0; attempt < 2; attempt++) {
    let res: SarvamAI.CreateChatCompletionV2Response;
    try {
      res = await getClient().chat.completionsV2({
        model: "sarvam-105b",
        reasoning_effort: "none",
        max_tokens: 4000,
        temperature: 0.6,
        messages: currentMessages,
        response_format: {
          type: "json_schema",
          json_schema: { name, schema, strict: true },
        },
      });
    } catch (err) {
      if (
        attempt === 0 &&
        err instanceof SarvamAIError &&
        (err.statusCode === 429 || err.statusCode === 503)
      ) {
        await sleep(5_000);
        continue;
      }
      throw err;
    }

    const choice = res.choices[0];
    if (choice?.finish_reason === "length") {
      if (attempt === 0) {
        currentMessages = [
          ...currentMessages,
          { role: "user", content: "Answer in half the length." },
        ];
        continue;
      }
      throw new Error("Response truncated at max_tokens");
    }

    const content = choice?.message.content ?? "";
    try {
      return JSON.parse(content) as T;
    } catch (err) {
      if (attempt === 0) continue;
      throw err;
    }
  }

  throw new Error("askJson failed after retry");
}

export async function decide(
  state: string | Record<string, unknown> | unknown[],
  question: string,
  criteria: string[],
): Promise<{ score: number; probabilities: number[] }> {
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

export async function seeImage(
  bytes: Uint8Array,
  mimeType: string,
  question: string,
): Promise<string> {
  const dataUrl = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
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
  bytes: Uint8Array,
  filename: string,
): Promise<string> {
  const c = getClient();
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

export async function transcribe(
  file: SarvamAI.DictateRequest["file"],
  dictateCode: SarvamAI.DictateLanguageCode,
): Promise<string> {
  const res = await getClient().dictate.transcribe({
    file,
    language_code: dictateCode,
    mode: "codemix",
  });
  return res.text;
}

export async function speak(text: string, code: LanguageCode): Promise<Buffer> {
  if (text.length > 2500) {
    throw new Error("Text exceeds 2,500 characters");
  }
  const lang = languages.find((l) => l.code === code);
  if (!lang) {
    throw new Error(`Unknown language code: ${code}`);
  }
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
  refAudio: NonNullable<SarvamAI.VoiceCloningRequest["ref_audio"]>,
  text: string,
  code: LanguageCode,
): Promise<Buffer> {
  if (text.length > 1000) {
    throw new Error("Text exceeds 1,000 characters");
  }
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
