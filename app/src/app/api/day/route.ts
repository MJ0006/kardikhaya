import { handle } from "@/lib/http";
import { nextDay } from "@/lib/next-day";

export const maxDuration = 300;

export async function POST() {
  return handle(async (userId) => ({ n: await nextDay(userId) }));
}
