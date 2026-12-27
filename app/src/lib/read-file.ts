import { strFromU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { SarvamAIError, SarvamAITimeoutError } from "sarvamai";
import { fileTypes, isPhoto, type FileKind, type SentFile } from "./file-types";
import { readDocument, seeImage } from "./sarvam";
import { LimitError } from "./spend";
import { createAdminClient } from "./supabase/admin";

// Every page costs money, and Sarvam read all 25 pages of a test file. The feedback uses about one page of text.
const MOST_PAGES = 5;
// A request to the image model may have 10 MB, and a photo grows by a third on its way.
const MAX_PHOTO_BYTES = 7 * 1024 * 1024;
const MAX_WORD_TEXT = 20_000_000;

const PHOTO_QUESTION =
  "First write down every word and number that can be read in this photo, exactly as it stands there. Then say in 2 to 5 plain sentences what the photo shows, for somebody who cannot see it. Do not guess who a person is.";

export async function firstPages(bytes: Uint8Array): Promise<{ bytes: Uint8Array; pages: number }> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const pages = pdf.getPageCount();
  if (pages <= MOST_PAGES) return { bytes, pages };
  const short = await PDFDocument.create();
  const wanted = Array.from({ length: MOST_PAGES }, (_, i) => i);
  for (const page of await short.copyPages(pdf, wanted)) short.addPage(page);
  return { bytes: await short.save(), pages: MOST_PAGES };
}

const signs: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// Out of the tables that Sarvam gives as HTML, and out of the XML in a Word file.
// Each pattern stops at the next "<" and none looks for spaces before a new line: a small file full of them stopped the whole site for minutes.
export function withoutTags(text: string): string {
  return text
    .replace(/<t[dh][^<>]*>\s*<\/t[dh]>/g, "")
    .replace(/<\/t[dh]>\s*(?=<t[dh])/g, ", ")
    .replace(/<\/(tr|p|h\d|li|w:p)>|<(w:)?br[^<>]*>/g, "\n")
    .replace(/<w:tab[^<>]*>/g, " ")
    .replace(/<[^<>]+>/g, "")
    .replace(/&(\w+);/g, (all, name) => signs[name] ?? all)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

// A Word file is a zip with its text in one place, so it costs nothing.
export function wordText(bytes: Uint8Array): string {
  const name = "word/document.xml";
  const files = unzipSync(bytes, {
    filter: (file) => file.name === name && file.originalSize < MAX_WORD_TEXT,
  });
  return withoutTags(strFromU8(files[name]));
}

export async function readFile(userId: string, { path }: SentFile): Promise<string | null> {
  const { data, error } = await createAdminClient().storage.from("work").download(path);
  // It was chosen more than a day ago and removed.
  if (error && "statusCode" in error && error.statusCode === "404") return null;
  if (error) throw error;
  return readBytes(userId, path, new Uint8Array(await data.arrayBuffer()));
}

// What stands in the file, or null when it cannot be read.
export async function readBytes(
  userId: string | null,
  path: string,
  bytes: Uint8Array,
): Promise<string | null> {
  try {
    let text: string;
    if (isPhoto(path)) {
      if (bytes.length > MAX_PHOTO_BYTES) return null;
      text = await seeImage(userId, bytes, fileTypes[path.split(".").at(-1) as FileKind], PHOTO_QUESTION);
    } else if (path.endsWith(".pdf")) {
      const short = await firstPages(bytes);
      text = withoutTags(await readDocument(userId, short.bytes, "work.pdf", short.pages));
    } else {
      text = wordText(bytes);
    }
    return text.trim() || null;
  } catch (error) {
    // The file is fine, and the person can send it again: over the limit, busy, out of credit, no connection.
    const refused =
      error instanceof SarvamAIError && [400, 413, 415, 422].includes(error.statusCode ?? 0);
    if (
      error instanceof LimitError ||
      error instanceof SarvamAITimeoutError ||
      (error instanceof SarvamAIError && !refused)
    ) {
      throw error;
    }
    console.error(error);
    return null;
  }
}
