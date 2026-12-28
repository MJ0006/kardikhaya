import { HttpError, handle } from "@/lib/http";
import { markStep } from "@/lib/steps";

// The person marks a step of their plan as finished, or opens it again.
export async function POST(request: Request) {
  return handle(async (userId) => {
    const body = (await request.json().catch(() => null)) as { step?: unknown; done?: unknown } | null;
    if (typeof body?.step !== "string" || typeof body.done !== "boolean") {
      throw new HttpError(400);
    }
    await markStep(userId, body.step, body.done);
    return { ok: true };
  });
}
