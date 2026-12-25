import { SarvamAIError } from "sarvamai";
import { LimitError } from "./spend";
import { getUserId } from "./supabase/server";

export class HttpError extends Error {
  readonly status: 400 | 409;

  constructor(status: 400 | 409, message?: string) {
    super(message ?? String(status));
    this.name = "HttpError";
    this.status = status;
  }
}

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
      const code = error.status === 400 ? "bad_input" : "wrong_state";
      return Response.json({ error: code }, { status: error.status });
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
