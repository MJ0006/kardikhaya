export type Applied = "no" | "partly" | "yes";

// "waiting" means that the work was sent and has no feedback yet.
export function isAccepted(day: {
  feedback?: { applied: Applied | "waiting" } | null;
}): boolean {
  return day.feedback?.applied === "partly" || day.feedback?.applied === "yes";
}

// did: how sure it is, from 0 to 1, that they did something for the task. In 34 tests, empty words had 0.14 at most and real work 0.69 at least.
export function verdict(did: number, partly: number, yes: number): Applied {
  if (did < 0.4) return "no";
  return yes >= partly ? "yes" : "partly";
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
