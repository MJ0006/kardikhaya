import { giveBack, LimitError, spend, spendMore } from "./spend";

// A search costs about 0.0009 dollars.
const WEB_RUPEES = 0.1;
const RUPEES_PER_DOLLAR = 90;
const SEARCH_TIMEOUT_MS = 6_000;
const READ_PAGE_TIMEOUT_MS = 30_000;

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function isHttpUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value.startsWith("http://") || value.startsWith("https://"))
  );
}

async function postTreg(
  userId: string | null,
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown> | null> {
  const token = process.env.TREG_TOKEN;
  if (!token) return null;

  if (userId !== null) await spend(userId, "web", WEB_RUPEES);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "X-Treg-Token": token,
      "Content-Type": "application/json",
      "X-Treg-Route-Max-Cost": "0.01",
      // The monthly limit of 5 dollars at treg counts only the calls with this name.
      "X-Treg-Meta": "customer=kardikhaya",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (userId !== null) {
    const dollars = Number(res.headers.get("x-treg-cost-micro")) / 1_000_000;
    // No credit left, busy or broken. A page that does not exist keeps its price, or anybody could ask for such pages without end.
    const refused = res.status === 402 || res.status === 429 || res.status >= 500;
    if (refused && !dollars) await giveBack(userId, "web", WEB_RUPEES);
    else await spendMore(userId, "web", dollars * RUPEES_PER_DOLLAR - WEB_RUPEES);
  }
  if (!res.ok) {
    // 402 means that the account is empty. Without this line nobody noticed that lessons had no links any more.
    console.error(`treg answered ${res.status}`);
    return null;
  }

  const data: unknown = await res.json();
  if (typeof data !== "object" || data === null) return null;
  // The answer of a routed call stands in output, that of a single service does not.
  const { output = data } = data as Record<string, unknown>;
  if (typeof output !== "object" || output === null) return null;
  return output as Record<string, unknown>;
}

export async function search(
  userId: string | null,
  q: string,
): Promise<{ title: string; url: string }[]> {
  try {
    // A search takes 1 to 3 seconds but sometimes hangs, so a second try beats a longer wait.
    const ask = () =>
      postTreg(
        userId,
        "https://treg.to/call/treg.web.search",
        { q, limit: 5 },
        SEARCH_TIMEOUT_MS,
      );
    const output = (await ask().catch(() => null)) ?? (await ask());
    const results = output?.results;
    if (!Array.isArray(results)) return [];

    const items: { title: string; url: string }[] = [];
    for (const row of results) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      const url = isHttpUrl(r.url) ? r.url : isHttpUrl(r.link) ? r.link : null;
      if (!url) continue;
      const title = nonEmptyString(r.title) ?? nonEmptyString(r.name) ?? "";
      // Video titles come glued to the channel and the date: "Price your artYouTube · AnnaJun 1, 2025".
      items.push({ title: title.split("YouTube · ")[0].trim(), url });
      if (items.length >= 5) break;
    }
    return items;
  } catch (error) {
    if (error instanceof LimitError) throw error;
    return [];
  }
}

export async function readPage(
  userId: string | null,
  url: string,
  timeoutMs = READ_PAGE_TIMEOUT_MS,
): Promise<string | null> {
  try {
    const output = await postTreg(
      userId,
      "https://treg.to/call/treg.web.extract",
      {
        url,
      },
      timeoutMs,
    );
    const pages = output?.pages;
    if (!Array.isArray(pages)) return null;

    for (const page of pages) {
      if (typeof page !== "object" || page === null) continue;
      const p = page as Record<string, unknown>;
      const text =
        nonEmptyString(p.markdown) ??
        nonEmptyString(p.text) ??
        nonEmptyString(p.content) ??
        nonEmptyString(p.raw_content);
      if (text) return text;
    }
    return null;
  } catch (error) {
    if (error instanceof LimitError) throw error;
    return null;
  }
}

// A piece of what is said in a video, and the second in which it begins.
export type Line = { text: string; start: number };

export async function readVideo(
  userId: string | null,
  video: string,
  timeoutMs: number,
): Promise<Line[] | null> {
  try {
    const output = await postTreg(
      userId,
      "https://treg.to/call/crawl4ai.youtube.video.captions",
      { video, language: "en" },
      timeoutMs,
    );
    const rows = output?.rows as { segments?: { text?: unknown; start_s?: unknown }[] }[] | undefined;
    const lines = (rows?.[0]?.segments ?? []).flatMap(({ text, start_s }) =>
      typeof text === "string" && typeof start_s === "number" ? [{ text, start: start_s }] : [],
    );
    return lines.length > 0 ? lines : null;
  } catch (error) {
    if (error instanceof LimitError) throw error;
    return null;
  }
}
