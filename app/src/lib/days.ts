export type Applied = "no" | "partly" | "yes";

export function isAccepted(day: {
  feedback?: { applied: Applied } | null;
}): boolean {
  return day.feedback != null && day.feedback.applied !== "no";
}

export function verdict([no, partly, yes]: [number, number, number]): Applied {
  if (no >= 0.7) return "no";
  return yes >= partly ? "yes" : "partly";
}

export function keepLinks<T>(numbers: number[], results: T[]): T[] {
  const seen = new Set<number>();
  const kept: T[] = [];
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > results.length || seen.has(n)) {
      continue;
    }
    seen.add(n);
    kept.push(results[n - 1]);
    if (kept.length >= 3) break;
  }
  return kept;
}

export function ideaList<T extends { title: string }>(
  days: {
    day_number: number;
    ideas?: T[] | null;
    topic?: { title: string } | null;
  }[],
): T[] {
  const used = new Set<string>();
  for (const day of days) {
    if (day.topic?.title) used.add(day.topic.title);
  }

  const sorted = [...days].sort((a, b) => b.day_number - a.day_number);
  const out: T[] = [];
  for (const day of sorted) {
    for (const idea of day.ideas ?? []) {
      if (!used.has(idea.title)) {
        out.push(idea);
      }
    }
  }
  return out;
}
