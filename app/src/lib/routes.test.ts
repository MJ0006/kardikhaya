import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Whoever is asking: nobody, or somebody with an account that is not from Google.
const { getClaims, touched } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  touched: vi.fn(() => {
    throw new Error("A stranger got as far as the data");
  }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims }, from: touched, rpc: touched, storage: { from: touched } }),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: touched }));

import { noteFor } from "./phone";

type Handler = (request: Request, context: { params: Promise<object> }) => Promise<Response>;

const FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), "../app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

// Reads the folder, so that a new route is tested without a change here.
const files = readdirSync(FOLDER, { recursive: true, encoding: "utf8" }).filter((file) => path.basename(file) === "route.ts");
const handlers: { name: string; method: string; handler: Handler }[] = [];
for (const file of files) {
  const route = (await import(pathToFileURL(path.join(FOLDER, file)).href)) as Record<string, Handler>;
  for (const method of METHODS) {
    if (route[method]) handlers.push({ name: `${method} /api/${path.dirname(file).replaceAll("\\", "/")}`, method, handler: route[method] });
  }
}

vi.stubEnv("CRON_SECRET", "the right one");
vi.stubEnv("COACH_SECRET", "a wrong one");
const forged = noteFor("somebody", 1, "+910000000000");
vi.stubEnv("COACH_SECRET", "the right one");
vi.stubGlobal("fetch", touched);
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// Has something for every route: a wrong secret for the evening calls, a forged signature for the result of a call.
const ask = (method: string) =>
  new Request("https://example.com/api", {
    method,
    headers: { authorization: "Bearer a wrong one", "x-api-key": "x", "content-type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify({ status: "connected", interaction_id: "x", webhook_config: { metadata: forged } }),
  });

describe("every route refuses strangers", () => {
  // With brackets: what this gives back would be called after each test.
  beforeEach(() => {
    touched.mockClear();
  });

  it("finds the routes", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(handlers.length).toBeGreaterThanOrEqual(files.length);
  });

  describe.each([
    ["without a login", null],
    ["with an account that is not from Google", { claims: { sub: "somebody", app_metadata: { providers: ["email"] } } }],
  ])("%s", (_, data) => {
    it.each(handlers)("$name", async ({ method, handler }) => {
      getClaims.mockResolvedValue({ data });
      const response = await handler(ask(method), { params: Promise.resolve({ n: "1", path: ["x"] }) });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "signed_out" });
      expect(touched).not.toHaveBeenCalled();
    });
  });
});
