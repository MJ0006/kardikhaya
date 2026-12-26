import type { SarvamAI } from "sarvamai";
import { system } from "./common";

export type NotesResult = { notes: string[]; quotes: string[] };

export const notesSchema = {
  type: "object",
  properties: {
    notes: {
      type: "array",
      items: { type: "string" },
      minItems: 12,
      maxItems: 20,
    },
    quotes: {
      type: "array",
      items: { type: "string" },
      minItems: 3,
      maxItems: 5,
    },
  },
  required: ["notes", "quotes"],
  additionalProperties: false,
};

export function notesMessages(
  languageName: string,
  question: string,
  part: string,
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<question>${question}</question>
<answer_part>
${part}
</answer_part>

This is one part of a long spoken answer. Another writer will only see your notes, never the answer itself.
Write 12 to 20 notes that together cover the whole part from its first to its last sentence, in the order the person said things. Write them in the person's own voice, with "I". Each note is one full sentence that makes sense alone: say what it is about, never only "it" or "that". Use only what stands in <answer_part>. Keep every name, number, price, date, place and tool. Always keep what they made, what went wrong, what they avoid or cannot do, and what they want. When they corrected themselves, keep the corrected version. Leave out small talk and repetition.
For quotes, copy 3 to 5 sentences that show how this person talks or what matters to them. Copy each one letter by letter from the answer, without changing a word.`,
    },
  ];
}
