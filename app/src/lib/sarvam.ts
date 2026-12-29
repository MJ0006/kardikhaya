import { SarvamAI, SarvamAIClient, SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import { languages, type LanguageCode } from "./languages";
import { giveBack, spend, spendMore } from "./spend";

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

// All visitors share 60 calls a minute, so a call may have to wait for a free place. Two visitors at once used them up for longer than 20 seconds. The page waits 90 seconds.
async function whenFree<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      const busy =
        err instanceof SarvamAIError && (err.statusCode === 429 || err.statusCode === 503);
      if (!busy || attempt === 10) throw err;
      await sleep(5_000);
    }
  }
}

// The file or the text itself is wrong. When these came back too, anybody could send rubbish without end and take all 60 calls a minute.
const THEIR_FAULT = [400, 413, 415, 422];

// Sarvam bills what it answers, not what it refuses, for example when the app has no credit left.
async function refund(error: unknown, userId: string | null, kind: string, rupees: number): Promise<void> {
  if (
    userId !== null &&
    error instanceof SarvamAIError &&
    error.statusCode !== undefined &&
    !THEIR_FAULT.includes(error.statusCode)
  ) {
    await giveBack(userId, kind, rupees);
  }
}

// Takes the price, then waits for a free place.
async function paidCall<T>(userId: string | null, kind: string, rupees: number, call: () => Promise<T>): Promise<T> {
  if (userId !== null) await spend(userId, kind, rupees);
  try {
    return await whenFree(call);
  } catch (error) {
    await refund(error, userId, kind, rupees);
    throw error;
  }
}

const TEXT_RUPEES = 0.15;
const PRISM_RUPEES = 0.05;
// A text takes 1 to 10 seconds, but about one call in some hundreds never comes back.
const TEXT_TIMEOUT_S = 25;
// Parts of a lesson took 3 to 4 seconds with the new voices. After this time the other voice reads it.
const NEW_VOICE_TIMEOUT_S = 20;
const VOICE_RUPEES_PER_SECOND = 0.01;
const DOC_POLL_MS = 5_000;
// 25 pages took 4 seconds. The page waits 90 seconds for the feedback.
const DOC_TIMEOUT_MS = 60 * 1_000;
const PAGE_RUPEES = 0.5;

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
      const res = await whenFree(() => getClient().chat.completionsV2({
        model: "sarvam-105b",
        reasoning_effort: "none",
        max_tokens: 4000,
        temperature: 0.6,
        // The model sometimes starts a new line and then never stops writing blank space.
        stop: ["\n"],
        messages: asked,
        response_format: { type: "json_schema", json_schema: { name, schema, strict: true } },
      }, { timeoutInSeconds: TEXT_TIMEOUT_S }));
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
      await refund(err, userId, "text", TEXT_RUPEES);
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
  const res = await paidCall(userId, "decide", PRISM_RUPEES, () =>
    getClient().decisions.create({
      model: "sarvam-prism",
      state,
      questions: {
        q: {
          type: "score",
          instructions: question,
          criteria,
        },
      },
    }),
  );

  const answer = res.answers.q;
  if (!answer || answer.type !== "score") {
    throw new Error("Unexpected decision answer type");
  }

  return {
    score: answer.score,
    probabilities: criteria.map((_, i) => answer.probabilities[String(i)] ?? 0),
  };
}

// Many questions about the same thing in one call.
export async function judge(
  userId: string | null,
  state: Record<string, unknown>,
  questions: Record<string, SarvamAI.SystemOneQuestion>,
): Promise<Record<string, SarvamAI.SystemOneAnswer>> {
  const res = await paidCall(userId, "decide", PRISM_RUPEES, () =>
    getClient().decisions.create({ model: "sarvam-prism", state, questions }),
  );
  if (userId !== null) {
    await spendMore(userId, "decide", (res.usage.input_tokens * 4) / 1_000_000 - PRISM_RUPEES);
  }
  return res.answers;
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
  const res = await paidCall(userId, "image", 0.15, () =>
    getClient().chat.completionsV2({
      model: "glm5.3-flash",
      // Enough for a photo of a whole page with handwriting.
      max_tokens: 1500,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: question },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  );
  return res.choices[0]?.message.content ?? "";
}

export async function readDocument(
  userId: string | null,
  bytes: Uint8Array,
  filename: string,
  pages: number,
): Promise<string> {
  const c = getClient();
  const { job_id } = await paidCall(userId, "document", pages * PAGE_RUPEES, () =>
    c.docAi.parse({
      file: [{ data: Buffer.from(bytes), filename }],
      output_format: "json",
    }),
  );

  const deadline = Date.now() + DOC_TIMEOUT_MS;
  let completed = false;
  while (Date.now() < deadline) {
    await sleep(DOC_POLL_MS);
    const job = await whenFree(() => c.docAi.getStatus(job_id));
    if (job.status === "completed" || job.status === "partially_completed") {
      completed = true;
      break;
    }
    if (job.status === "failed" || job.status === "rejected") {
      throw new Error(job.error?.message ?? `Document job ${job.status}`);
    }
  }
  if (!completed) {
    throw new Error(`Document job ${job_id} timed out`);
  }

  const results = await whenFree(() => c.docAi.getResults(job_id, { format: "json" }));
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
  const res = await paidCall(userId, "transcribe", seconds * VOICE_RUPEES_PER_SECOND, () =>
    getClient().dictate.transcribe({
      file,
      language_code: "auto",
      mode: "codemix",
    }),
  );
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
  newVoice?: string,
): Promise<Buffer> {
  if (text.length > 2500) {
    throw new Error("Text exceeds 2,500 characters");
  }
  const lang = languages.find((l) => l.code === code);
  if (!lang) {
    throw new Error(`Unknown language code: ${code}`);
  }
  const say = async (model: string, timeoutInSeconds?: number) => {
    const res = await getClient().textToSpeech.convert(
      {
        text,
        language_code: code,
        model: model as SarvamAI.TextToSpeechModel,
        // Malayalam and Odia voices work at runtime but are not listed in sarvamai@1.1.25 types.
        speaker: lang.voice as SarvamAI.TextToSpeechSpeaker,
        output_audio_codec: "mp3",
      },
      { timeoutInSeconds },
    );
    if (!res.audios[0]) {
      throw new Error("No audio returned");
    }
    return Buffer.from(res.audios[0], "base64");
  };
  let voice = newVoice;
  return paidCall(userId, "speak", text.length * 0.002, async () => {
    if (voice) {
      try {
        return await say(voice, NEW_VOICE_TIMEOUT_S);
      } catch (error) {
        // Malayalam and Odia do not have it yet. The message of the error can hold the name of the model, which is not public.
        console.error("The new voice failed", code, error instanceof SarvamAIError ? error.statusCode : "");
        voice = undefined;
      }
    }
    return say("bulbul:v4-flash");
  });
}

// Sarvam takes no more for a copied voice.
export const MOST_CLONED = 1_000;

export async function speakAs(
  userId: string | null,
  refAudio: NonNullable<SarvamAI.VoiceCloningRequest["ref_audio"]>,
  text: string,
  code: LanguageCode,
): Promise<Buffer> {
  if (text.length > MOST_CLONED) {
    throw new Error("Text exceeds 1,000 characters");
  }
  const res = await paidCall(userId, "clone", text.length * 0.002, () =>
    getClient().voiceCloning.convert({
      ref_audio: refAudio,
      text,
      language_code: code,
      output_audio_codec: "mp3",
    }),
  );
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
