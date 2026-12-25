import { createAdminClient } from "./supabase/admin";

export class LimitError extends Error {
  readonly limit: "user_cap" | "app_cap";

  constructor(limit: "user_cap" | "app_cap") {
    super(limit);
    this.name = "LimitError";
    this.limit = limit;
  }
}

export async function spend(
  userId: string,
  kind: string,
  rupees: number,
): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("spend", {
    p_user: userId,
    p_kind: kind,
    p_rupees: rupees,
    p_user_cap: 50,
    p_app_cap: Number(process.env.DAILY_RUPEE_CAP) || 0,
  });
  if (error) throw error;
  if (data !== "ok") {
    throw new LimitError(data === "user_cap" ? "user_cap" : "app_cap");
  }
}

export async function creditsLeft(userId: string): Promise<number> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from("api_calls")
    .select("rupees")
    .eq("user_id", userId)
    .gt("created_at", since);
  if (error) throw error;

  let total = 0;
  for (const row of data ?? []) {
    total += Number(row.rupees);
  }
  return Math.max(0, Math.floor(500 - 10 * total));
}
