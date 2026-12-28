import { createAdminClient } from "../src/lib/supabase/admin";

const PAGE_SIZE = 1000;
const REMOVE_BATCH_SIZE = 100;
const TABLES = ["profiles", "answers", "days", "api_calls"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USAGE = [
  "npx tsx --env-file=../.env scripts/delete-person.ts someone@example.com            shows what there is",
  "npx tsx --env-file=../.env scripts/delete-person.ts someone@example.com --delete   deletes it for good",
].join("\n");

type Table = (typeof TABLES)[number];
type RowCounts = Record<Table, number>;
type Account = { id: string; email: string | null; hasAccount: boolean };

function fail(message: string): never {
  throw new Error(message);
}

function isEmail(value: string): boolean {
  const at = value.indexOf("@");
  if (at <= 0 || at !== value.lastIndexOf("@") || /\s/.test(value)) return false;
  const domain = value.slice(at + 1);
  const dot = domain.indexOf(".");
  return dot > 0 && dot < domain.length - 1;
}

function parseArgs(args: string[]): { target: string; isId: boolean; shouldDelete: boolean } {
  if (args.length < 1 || args.length > 2) fail(USAGE);
  if (args.length === 2 && args[1] !== "--delete") fail(USAGE);

  const target = args[0].trim();
  if (UUID_RE.test(target)) {
    return { target: target.toLowerCase(), isId: true, shouldDelete: args.length === 2 };
  }
  if (isEmail(target)) {
    return { target: target.toLowerCase(), isId: false, shouldDelete: args.length === 2 };
  }
  fail(USAGE);
}

function printCounts(fileCount: number, rows: RowCounts) {
  console.log(`Files: ${fileCount}`);
  for (const table of TABLES) {
    console.log(`${table}: ${rows[table]}`);
  }
}

async function main() {
  const { target, isId, shouldDelete } = parseArgs(process.argv.slice(2));
  const admin = createAdminClient();
  const work = admin.storage.from("work");

  async function findAccount(): Promise<Account> {
    if (isId) {
      const { data, error } = await admin.auth.admin.getUserById(target);
      if (error) {
        if (error.status === 404) {
          console.log("No account with this id. Looking for files only.");
          return { id: target, email: null, hasAccount: false };
        }
        fail(error.message);
      }
      return { id: data.user.id, email: data.user.email ?? null, hasAccount: true };
    }

    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
      if (error) fail(error.message);
      const match = data.users.find((user) => user.email?.trim().toLowerCase() === target);
      if (match) {
        return { id: match.id, email: match.email ?? target, hasAccount: true };
      }
      if (data.users.length < PAGE_SIZE) {
        fail("No account with this email.");
      }
    }
  }

  async function listFiles(folder: string): Promise<string[]> {
    const paths: string[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await work.list(folder, {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) fail(error.message);
      for (const entry of data) {
        const entryPath = `${folder}/${entry.name}`;
        if (entry.id === null) {
          paths.push(...(await listFiles(entryPath)));
        } else {
          paths.push(entryPath);
        }
      }
      if (data.length < PAGE_SIZE) break;
    }
    return paths;
  }

  async function countRows(userId: string): Promise<RowCounts> {
    const counts = {} as RowCounts;
    for (const table of TABLES) {
      const { count, error } = await admin
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      if (error) fail(error.message);
      if (count === null) fail(`Could not count rows in ${table}.`);
      counts[table] = count;
    }
    return counts;
  }

  const account = await findAccount();
  const files = await listFiles(account.id);
  const rows = await countRows(account.id);

  if (account.email) console.log(`Email: ${account.email}`);
  console.log(`ID: ${account.id}`);
  printCounts(files.length, rows);

  if (!shouldDelete) {
    console.log("Nothing was deleted. Add --delete to delete all of this for good.");
    return;
  }

  // 1. Delete files before the account, so a failure never orphans them.
  for (let i = 0; i < files.length; i += REMOVE_BATCH_SIZE) {
    const { error } = await work.remove(files.slice(i, i + REMOVE_BATCH_SIZE));
    if (error) fail(error.message);
  }
  const filesAfterRemove = await listFiles(account.id);
  if (filesAfterRemove.length > 0) {
    fail(
      account.hasAccount
        ? `${filesAfterRemove.length} file(s) are still there. Stopped before deleting the account.`
        : `${filesAfterRemove.length} file(s) are still there.`,
    );
  }

  // 2. Delete the account; rows in all four tables cascade with it.
  if (account.hasAccount) {
    const { error } = await admin.auth.admin.deleteUser(account.id);
    if (error) fail(error.message);
  }

  // 3. Verify files and rows are all gone.
  const remainingFiles = await listFiles(account.id);
  const remainingRows = await countRows(account.id);
  const remainingTotal =
    remainingFiles.length + TABLES.reduce((sum, table) => sum + remainingRows[table], 0);
  if (remainingTotal === 0) {
    console.log("Everything of this person is gone.");
  } else {
    console.log("Still there:");
    printCounts(remainingFiles.length, remainingRows);
    process.exitCode = 1;
  }

  // 4. Remind the owner about previously issued upload links.
  console.log(
    `Run it once more in 2 hours with the id ${account.id}. An upload link that was given out before works that long.`,
  );
}

// No process.exit(): on Windows it crashes while a connection is still closing.
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
