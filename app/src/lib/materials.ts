import { fileTypes, isPhoto, type FileKind } from "./file-types";
import { clean } from "./http";
import { FIRST_MATERIAL, isMaterial, type Answer } from "./interview";
import { materialMessages, materialSchema } from "./prompts/materials";
import { sentencesOf, type Profile } from "./prompts/profile";
import { askJson, judge } from "./sarvam";

// Up to 5 links and 3 files. Each has a number of its own, so that two devices cannot write over each other.
export const LINK_NUMBERS = [0, 1, 2, 3, 4].map((i) => FIRST_MATERIAL + i);
export const FILE_NUMBERS = [0, 1, 2].map((i) => FIRST_MATERIAL + 10 + i);

const READ_LENGTH = 12_000;
const TRUE_FROM = 0.5;
// A phone number or an email address, their own or of somebody else. Prices and years are shorter.
const CONTACT = /\S@\S|(?:\d[\s().-]*){9,}/;
// Asked about every note. "True?" alone let a stranger's life pass, and a name with its phone number.
const KEPT_OUT = {
  other: "Is this sentence mainly about another person than the one who sent it, such as a customer, a relative, a reference or somebody that a page reports about",
  private: "Does this sentence tell something private that has nothing to do with their work, such as a date of birth, an address, a marriage or their children",
};

export const materialNames = (answers: Answer[]): string[] =>
  answers.filter(isMaterial).map(({ topic }) => topic ?? "");

export const materialFolder = (userId: string) => `${userId}/interview/`;

// The number in the name of a file: 1011.pdf. null when it is not a file of this person.
export function fileNumber(userId: string, path: unknown): number | null {
  if (typeof path !== "string" || !path.startsWith(materialFolder(userId))) return null;
  const [name, kind, more] = path.slice(materialFolder(userId).length).split(".");
  const n = FILE_NUMBERS.find((number) => String(number) === name);
  return n !== undefined && Object.hasOwn(fileTypes, kind as FileKind) && more === undefined ? n : null;
}

// People leave out "https://".
export function linkIn(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  const text = clean(value);
  const url = URL.parse(text) ?? URL.parse(`https://${text}`);
  return url && ["http:", "https:"].includes(url.protocol) && url.hostname.includes(".") ? url.href : null;
}

// What a page or a file shows about them, in single sentences. Only what Prism finds in the text again.
export async function notesFrom(
  userId: string | null,
  languageName: string,
  first: Answer,
  path: string | null,
  text: string,
): Promise<string[]> {
  const who = first.notes ?? first.answer ?? "";
  // An emoji that is cut in half is a text that the database refuses.
  const work = text.slice(0, READ_LENGTH).toWellFormed();
  const kind = path === null ? "web page" : isPhoto(path) ? "photo" : "document";
  const { notes } = await askJson<{ notes: string[] }>(
    userId,
    "material",
    materialSchema,
    materialMessages(languageName, who, kind, work),
  );
  const lines = notes.map((note) => clean(note).replace(/\s+/g, " ")).filter((line) => line && !CONTACT.test(line));
  if (lines.length === 0) return [];
  const answers = await judge(
    userId,
    { who_they_are: who, their_work: work },
    Object.fromEntries(
      lines.flatMap((line, i) =>
        Object.entries({
          true: "Does their_work show that this is true for the person who sent it, or for their work",
          ...KEPT_OUT,
        }).map(([name, question]) => [`${name}_${i}`, { type: "noul" as const, instructions: `${question}: "${line}"` }]),
      ),
    ),
  );
  const sure = (name: string) => {
    const answer = answers[name];
    return answer?.type === "noul" ? answer.noul : 0;
  };
  return lines.filter(
    (_, i) =>
      sure(`true_${i}`) >= TRUE_FROM && Object.keys(KEPT_OUT).every((name) => sure(`${name}_${i}`) < TRUE_FROM),
  );
}

// The page or the file behind each fact that does not come from an answer.
export function sourcesOf(
  { facts = [], said = [] }: Pick<Profile, "facts" | "said">,
  answers: Answer[],
): Record<string, string> {
  const names = new Map(
    answers
      .filter(isMaterial)
      .flatMap(({ topic, answer }) => sentencesOf(answer ?? "").map((line) => [line, topic ?? ""])),
  );
  return Object.fromEntries(
    facts.flatMap((fact, i) => {
      const name = said[i]?.split("\n").map((line) => names.get(line)).find(Boolean);
      return name ? [[fact, name]] : [];
    }),
  );
}
