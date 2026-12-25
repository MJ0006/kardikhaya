import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../src/lib/supabase/admin";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TABLES_WITH_READ = ["profiles", "answers", "days"] as const;
const ALL_TABLES = ["profiles", "answers", "days", "api_calls"] as const;

let failed = false;

function report(ok: boolean, name: string, detail: string) {
  if (!ok) failed = true;
  const clean = detail.replace(/\s+/g, " ").trim().slice(0, 140);
  console.log(`${ok ? "OK" : "FAIL"} ${name}${clean ? ` ${clean}` : ""}`);
}

function summarize(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatError(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const code = "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
    const msg =
      err instanceof Error
        ? err.message
        : "message" in err
          ? String((err as { message?: unknown }).message)
          : summarize(err);
    return code ? `[${code}] ${msg}` : msg;
  }
  return String(err);
}

function makePublicClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}

async function expectRefused(
  name: string,
  run: () => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>,
  rejectUnique = false,
) {
  try {
    const { data, error } = await run();
    if (!error) {
      report(false, name, `expected error, got data=${summarize(data)}`);
      return;
    }
    if (rejectUnique && error.code === "23505") {
      report(false, name, `got unique violation instead of refusal: ${formatError(error)}`);
      return;
    }
    report(true, name, formatError(error));
  } catch (err) {
    report(true, name, formatError(err));
  }
}

async function expectOwnRow(
  name: string,
  client: SupabaseClient,
  table: (typeof TABLES_WITH_READ)[number],
  expectedUserId: string,
) {
  try {
    const { data, error } = await client.from(table).select("user_id");
    if (error) {
      report(false, name, formatError(error));
      return;
    }
    const rows = data ?? [];
    const ok = rows.length === 1 && rows[0]?.user_id === expectedUserId;
    report(ok, name, `rows=${rows.length} ${summarize(rows)}`);
  } catch (err) {
    report(false, name, formatError(err));
  }
}

async function expectEmptyList(
  name: string,
  client: SupabaseClient,
  folder: string,
) {
  try {
    const { data, error } = await client.storage.from("work").list(folder);
    if (error) {
      report(true, name, formatError(error));
      return;
    }
    const items = data ?? [];
    report(items.length === 0, name, `items=${items.length} ${summarize(items.map((i) => i.name))}`);
  } catch (err) {
    report(true, name, formatError(err));
  }
}

function insertPayload(
  table: (typeof ALL_TABLES)[number],
  userId: string,
): Record<string, unknown> {
  if (table === "profiles") return { user_id: userId, language: "hi-IN" };
  if (table === "answers") {
    return { user_id: userId, n: 2, round: "basics", question: "Check 2" };
  }
  if (table === "days") return { user_id: userId, day_number: 2 };
  return { user_id: userId, kind: "check", rupees: 1 };
}

function updatePayload(
  table: (typeof ALL_TABLES)[number],
): Record<string, unknown> {
  if (table === "profiles") return { language: "hi-IN" };
  if (table === "answers") return { answer: "changed" };
  if (table === "days") return { own_task: "changed" };
  return { kind: "changed" };
}

async function main() {
  const admin = createAdminClient();
  const stamp = Date.now();
  const email1 = `check-1-${stamp}@example.com`;
  const email2 = `check-2-${stamp}@example.com`;
  const password1 = randomBytes(24).toString("base64url");
  const password2 = randomBytes(24).toString("base64url");

  const createdUserIds: string[] = [];
  const uploadedPaths: string[] = [];

  try {
    // 1. Create two confirmed users.
    const [u1Res, u2Res] = await Promise.all([
      admin.auth.admin.createUser({
        email: email1,
        password: password1,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: email2,
        password: password2,
        email_confirm: true,
      }),
    ]);

    if (u1Res.data.user?.id) createdUserIds.push(u1Res.data.user.id);
    if (u2Res.data.user?.id) createdUserIds.push(u2Res.data.user.id);

    if (u1Res.error || !u1Res.data.user) {
      throw new Error(`createUser 1 failed: ${formatError(u1Res.error)}`);
    }
    if (u2Res.error || !u2Res.data.user) {
      throw new Error(`createUser 2 failed: ${formatError(u2Res.error)}`);
    }

    const user1Id = u1Res.data.user.id;
    const user2Id = u2Res.data.user.id;
    report(true, "create-users", `${email1}, ${email2}`);

    const user1Client = makePublicClient();
    const user2Client = makePublicClient();
    const visitorClient = makePublicClient();

    // Seed one row per table and sign both users in concurrently.
    const [seedRes, s1Res, s2Res] = await Promise.all([
      Promise.all([
        admin.from("profiles").insert([
          { user_id: user1Id, language: "en-IN" },
          { user_id: user2Id, language: "en-IN" },
        ]),
        admin.from("answers").insert([
          { user_id: user1Id, n: 1, round: "basics", question: "Check 1" },
          { user_id: user2Id, n: 1, round: "basics", question: "Check 1" },
        ]),
        admin.from("days").insert([
          { user_id: user1Id, day_number: 1 },
          { user_id: user2Id, day_number: 1 },
        ]),
      ]),
      user1Client.auth.signInWithPassword({ email: email1, password: password1 }),
      user2Client.auth.signInWithPassword({ email: email2, password: password2 }),
    ]);

    for (const r of seedRes) {
      if (r.error) throw new Error(`seed failed: ${formatError(r.error)}`);
    }
    if (s1Res.error) throw new Error(`signIn user 1 failed: ${formatError(s1Res.error)}`);
    if (s2Res.error) throw new Error(`signIn user 2 failed: ${formatError(s2Res.error)}`);
    report(true, "seed-and-signin", "3 tables seeded, 2 users signed in");

    // 2. Read checks.
    const readChecks = [
      ...TABLES_WITH_READ.flatMap((table) => [
        expectOwnRow(`user2-read-${table}`, user2Client, table, user2Id),
        expectRefused(`visitor-read-${table}`, () =>
          visitorClient.from(table).select("user_id"),
        ),
      ]),
      expectRefused("user2-read-api_calls", () =>
        user2Client.from("api_calls").select("id"),
      ),
      expectRefused("visitor-read-api_calls", () =>
        visitorClient.from("api_calls").select("id"),
      ),
    ];

    // 3. Write and spend RPC refusal checks.
    const writeChecks = ALL_TABLES.flatMap((table) => {
      const clients = [
        ["user1", user1Client],
        ["visitor", visitorClient],
      ] as const;
      return clients.flatMap(([label, client]) => [
        expectRefused(
          `${label}-insert-${table}`,
          () => client.from(table).insert(insertPayload(table, user1Id)),
          table === "profiles",
        ),
        expectRefused(`${label}-update-${table}`, () =>
          client.from(table).update(updatePayload(table)).eq("user_id", user1Id),
        ),
        expectRefused(`${label}-delete-${table}`, () =>
          client.from(table).delete().eq("user_id", user1Id),
        ),
      ]);
    });

    const rpcRefusalChecks = [
      expectRefused("user1-rpc-spend", () =>
        user1Client.rpc("spend", {
          p_user: user1Id,
          p_kind: "check",
          p_rupees: 1,
          p_user_cap: 50,
          p_app_cap: 100,
        }),
      ),
      expectRefused("visitor-rpc-spend", () =>
        visitorClient.rpc("spend", {
          p_user: user1Id,
          p_kind: "check",
          p_rupees: 1,
          p_user_cap: 50,
          p_app_cap: 100,
        }),
      ),
    ];

    // 4. Storage checks.
    const storageChecks = (async () => {
      const filePath = `${user1Id}/1/check.png`;
      const txtPath = `${user1Id}/1/check.txt`;
      const pngBytes = await readFile(path.join(__dirname, "samples", "check.png"));

      const uploadRes = await admin.storage
        .from("work")
        .upload(filePath, pngBytes, { contentType: "image/png", upsert: true });
      if (uploadRes.error) {
        report(false, "admin-upload-png", formatError(uploadRes.error));
        return;
      }
      uploadedPaths.push(filePath);
      report(true, "admin-upload-png", filePath);

      await Promise.all([
        expectRefused("user2-download-png", () =>
          user2Client.storage.from("work").download(filePath),
        ),
        expectRefused("visitor-download-png", () =>
          visitorClient.storage.from("work").download(filePath),
        ),
        expectEmptyList("user2-list-work", user2Client, `${user1Id}/1`),
        expectEmptyList("visitor-list-work", visitorClient, `${user1Id}/1`),
        (async () => {
          const { data, error } = await admin.storage
            .from("work")
            .upload(txtPath, Buffer.from("plain text"), {
              contentType: "text/plain",
              upsert: true,
            });
          if (!error) {
            uploadedPaths.push(txtPath);
            report(false, "admin-upload-text-refused", `expected error, got ${summarize(data)}`);
          } else {
            report(true, "admin-upload-text-refused", formatError(error));
          }
        })(),
      ]);
    })();

    await Promise.all([
      ...readChecks,
      ...writeChecks,
      ...rpcRefusalChecks,
      storageChecks,
    ]);

    // 5. Spend behavior with admin client.
    const user1SpendChecks = async () => {
      const r1 = await admin.rpc("spend", {
        p_user: user1Id,
        p_kind: "check",
        p_rupees: 5,
        p_user_cap: 5,
        p_app_cap: 1_000_000,
      });
      report(
        !r1.error && r1.data === "ok",
        "admin-spend-user1-ok",
        r1.error ? formatError(r1.error) : summarize(r1.data),
      );

      const r2 = await admin.rpc("spend", {
        p_user: user1Id,
        p_kind: "check",
        p_rupees: 1,
        p_user_cap: 5,
        p_app_cap: 1_000_000,
      });
      report(
        !r2.error && r2.data === "user_cap",
        "admin-spend-user1-user_cap",
        r2.error ? formatError(r2.error) : summarize(r2.data),
      );

      const r3 = await admin.rpc("spend", {
        p_user: user1Id,
        p_kind: "check",
        p_rupees: 1,
        p_user_cap: 50,
        p_app_cap: 0,
      });
      report(
        !r3.error && r3.data === "app_cap",
        "admin-spend-user1-app_cap",
        r3.error ? formatError(r3.error) : summarize(r3.data),
      );
    };

    const user2ConcurrentChecks = async () => {
      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          admin.rpc("spend", {
            p_user: user2Id,
            p_kind: "check",
            p_rupees: 1,
            p_user_cap: 3,
            p_app_cap: 1_000_000,
          }),
        ),
      );
      const errors = results.filter((r) => r.error);
      const okCount = results.filter((r) => !r.error && r.data === "ok").length;
      const capCount = results.filter((r) => !r.error && r.data === "user_cap").length;
      report(
        errors.length === 0 && okCount === 3 && capCount === 7,
        "admin-spend-user2-concurrent",
        `ok=${okCount} user_cap=${capCount} errors=${errors.length}`,
      );
    };

    await Promise.all([user1SpendChecks(), user2ConcurrentChecks()]);
  } catch (err) {
    report(false, "unexpected-error", formatError(err));
  } finally {
    // 6. Clean up uploaded files and only the two created users, then verify no rows remain.
    if (uploadedPaths.length > 0) {
      const { error } = await admin.storage.from("work").remove(uploadedPaths);
      report(
        !error,
        "cleanup-files",
        error ? formatError(error) : uploadedPaths.join(", "),
      );
    }

    if (createdUserIds.length > 0) {
      const delResults = await Promise.all(
        createdUserIds.map((id) => admin.auth.admin.deleteUser(id)),
      );
      const delErrors = delResults.filter((r) => r.error);
      report(
        delErrors.length === 0,
        "cleanup-users",
        delErrors.length === 0
          ? createdUserIds.join(", ")
          : delErrors.map((r) => formatError(r.error)).join("; "),
      );

      await Promise.all(
        ALL_TABLES.map(async (table) => {
          const { data, error } = await admin
            .from(table)
            .select("user_id")
            .in("user_id", createdUserIds);
          if (error) {
            report(false, `cleanup-check-${table}`, formatError(error));
            return;
          }
          const rows = data ?? [];
          report(
            rows.length === 0,
            `cleanup-check-${table}`,
            `rows=${rows.length}`,
          );
        }),
      );
    }
  }

  if (failed) {
    process.exitCode = 1;
  }
}

main();
