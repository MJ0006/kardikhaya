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

// Adds what a call cost above the price taken before it. It counts even above the limit, because Sarvam has billed it already.
export async function spendMore(
  userId: string,
  kind: string,
  rupees: number,
): Promise<void> {
  if (rupees <= 0) return;
  const { error } = await createAdminClient()
    .from("api_calls")
    .insert({ user_id: userId, kind, rupees });
  // The person gets their result all the same.
  if (error) console.error(error);
}

// Takes back the price of a call that Sarvam refused. Calls of one kind with the same price are alike, so the newest one goes.
export async function giveBack(
  userId: string,
  kind: string,
  rupees: number,
): Promise<void> {
  const calls = () => createAdminClient().from("api_calls");
  // Calls that are refused at the same moment find the same line. Only one of them can remove it, and the others look again.
  for (;;) {
    const { data: last, error } = await calls()
      .select("id")
      .eq("user_id", userId)
      .eq("kind", kind)
      .eq("rupees", rupees)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return console.error(error);
    if (!last) return;
    const { data: gone, error: deleteError } = await calls().delete().eq("id", last.id).select("id");
    if (deleteError) return console.error(deleteError);
    if (gone.length > 0) return;
  }
}

export async function creditsLeft(userId: string): Promise<number> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  let total = 0;
  // The database gives at most 1,000 rows at a time.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("api_calls")
      .select("rupees")
      .eq("user_id", userId)
      .gt("created_at", since)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data) {
      total += Number(row.rupees);
    }
    if (data.length < 1000) break;
  }
  return Math.max(0, Math.floor(500 - 10 * total));
}
