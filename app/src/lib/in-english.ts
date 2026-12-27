import { hasOtherLetters } from "./languages";
import { askJson } from "./sarvam";

// After a change of language, what was written before is still in the old one, and 9 of 39 lessons went on in it.
// English is the way out: translated straight into the new language, the old one was sometimes only spelled in new letters.
// "Write it in English letters" did the same in 4 of 14 calls. Asked for the meaning, it was none of 14.
// Gives everything back as it was when nothing in it has the letters of another Indian language.
export async function inEnglish<T>(
  userId: string | null,
  languageName: string,
  value: T,
): Promise<T> {
  const texts: string[] = [];
  JSON.stringify(value, (_, v) => {
    if (typeof v === "string") texts.push(v);
    return v;
  });
  if (!texts.some((text) => hasOtherLetters(languageName, text))) return value;

  const names = texts.map((_, i) => `t${i + 1}`);
  const schema = {
    type: "object",
    properties: Object.fromEntries(names.map((name) => [name, { type: "string" }])),
    required: names,
    additionalProperties: false,
  };
  const ask = () =>
    askJson<Record<string, string>>(userId, "translation", schema, [
      {
        role: "system",
        content:
          "You are a translator. You write plain, correct English for readers who know no other language. Numbers and names stay the same. Add nothing and leave nothing out.",
      },
      {
        role: "user",
        content: `${JSON.stringify(Object.fromEntries(names.map((name, i) => [name, texts[i]])))}

Say in English what each of these texts means.`,
      },
    ]);
  let done = await ask();
  if (hasOtherLetters("English", JSON.stringify(done))) done = await ask();

  let i = 0;
  return JSON.parse(JSON.stringify(value), (_, v) =>
    typeof v === "string" ? done[names[i++]] : v,
  );
}
