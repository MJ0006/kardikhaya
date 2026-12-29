import { handle } from "@/lib/http";
import { placeCall } from "@/lib/phone";

export const maxDuration = 60;

// "Call me now".
export async function POST() {
  return handle(async (userId) => ({ call: await placeCall(userId) }));
}
