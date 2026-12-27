import { notesMessages, notesSchema, type NotesResult } from "./prompts/notes";
import { askJson } from "./sarvam";

export const LONG_ANSWER = 12_000;

const PART_MAX = 6_000;
const SENTENCE_ENDS = [". ", "। ", "? ", "\n"];

function findCut(text: string, start: number, end: number): number {
  let best = -1;
  for (const sep of SENTENCE_ENDS) {
    if (end - sep.length < start) continue;
    const idx = text.lastIndexOf(sep, end - sep.length);
    if (idx >= start) {
      const after = idx + sep.length;
      if (after > best) best = after;
    }
  }
  if (best > start) return best;

  if (end - 1 >= start) {
    const space = text.lastIndexOf(" ", end - 1);
    if (space >= start) {
      return space + 1;
    }
  }

  return end;
}

export function splitText(text: string, max: number): string[] {
  const count = Math.ceil(text.length / max);
  if (count <= 1) return [text];

  const parts: string[] = [];
  let start = 0;

  for (let i = 1; i < count; i++) {
    const remaining = text.length - start;
    const share = Math.round(remaining / (count - i + 1));
    const cut = findCut(text, start, start + share);
    parts.push(text.slice(start, cut));
    start = cut;
  }

  parts.push(text.slice(start));
  return parts;
}

export async function condense(
  userId: string | null,
  text: string,
  question: string,
  languageName: string,
): Promise<string | null> {
  if (text.length <= LONG_ANSWER) return null;

  const parts = splitText(text, PART_MAX);
  const results = await Promise.all(
    parts.map((part) =>
      askJson<NotesResult>(
        userId,
        "notes",
        notesSchema,
        notesMessages(languageName, question, part),
      ),
    ),
  );

  const notes: string[] = [];
  const quotes: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const result = results[i];
    for (const note of result.notes) {
      notes.push(note);
    }
    for (const quote of result.quotes) {
      if (quote.length > 0 && part.includes(quote)) {
        quotes.push(`"${quote}"`);
      }
    }
  }

  if (quotes.length === 0) {
    return notes.join("\n");
  }
  return `${notes.join("\n")}\n\nExact words:\n${quotes.join("\n")}`;
}
