import { beforeEach, describe, expect, it, vi } from "vitest";

const { spend, spendMore } = vi.hoisted(() => ({ spend: vi.fn(), spendMore: vi.fn() }));
vi.mock("./spend", async (original) => ({
  ...(await original<typeof import("./spend")>()),
  spend,
  spendMore,
}));

import { LimitError } from "./spend";
import { search } from "./treg";

const page = { title: "A page", url: "https://example.com" };
const web = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  web.mockImplementation(async () =>
    Response.json({ output: { results: [page] } }, { headers: { "x-treg-cost-micro": "5000" } }),
  );
  vi.stubEnv("TREG_TOKEN", "test");
  vi.stubGlobal("fetch", web);
});

describe("search", () => {
  it("does not search for somebody without credits", async () => {
    spend.mockRejectedValue(new LimitError("user_cap"));
    await expect(search("user", "x")).rejects.toThrow(LimitError);
    expect(web).not.toHaveBeenCalled();
  });

  it("takes a price first, and adds what an expensive search cost above it", async () => {
    expect(await search("user", "x")).toEqual([page]);
    expect(spend).toHaveBeenCalledWith("user", "web", 0.1);
    expect(spendMore.mock.calls[0][2]).toBeCloseTo(0.35);
  });

  it("names the app, because the monthly limit at treg counts only calls with this name", async () => {
    await search(null, "x");
    expect(web.mock.calls[0][1].headers["X-Treg-Meta"]).toBe("customer=kardikhaya");
  });

  it("gives an empty list when the search service fails", async () => {
    web.mockRejectedValue(new Error("down"));
    expect(await search("user", "x")).toEqual([]);
  });
});
