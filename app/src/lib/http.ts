import { SarvamAIError } from "sarvamai";
import { LimitError } from "./spend";
import { getUserId } from "./supabase/server";

const codes = { 400: "bad_input", 409: "wrong_state", 503: "busy" };

export class HttpError extends Error {
  readonly status: 400 | 409 | 503;

  constructor(status: 400 | 409 | 503, message?: string) {
    super(message ?? String(status));
    this.name = "HttpError";
    this.status = status;
  }
}

// For every text that people send. The database refuses a zero sign and half an emoji, so their work could never be saved.
export const clean = (text: string) => text.replaceAll("\0", "").toWellFormed().trim();

export async function handle(
  work: (userId: string) => Promise<unknown>,
): Promise<Response> {
  try {
    const userId = await getUserId();
    if (!userId) {
      return Response.json({ error: "signed_out" }, { status: 401 });
    }
    const result = await work(userId);
    return Response.json(result);
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json({ error: codes[error.status] }, { status: error.status });
    }
    if (error instanceof LimitError) {
      return Response.json({ error: error.limit }, { status: 429 });
    }
    if (error instanceof SarvamAIError && error.statusCode === 402) {
      return Response.json({ error: "out_of_credit" }, { status: 402 });
    }
    console.error(error);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
