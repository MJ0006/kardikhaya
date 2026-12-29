import type { SarvamAI } from "sarvamai";
import { system } from "./common";

const MOST_NOTES = 6;

export const materialSchema = {
  type: "object",
  properties: {
    notes: { type: "array", items: { type: "string" }, maxItems: MOST_NOTES },
  },
  required: ["notes"],
  additionalProperties: false,
};

// kind: "web page", "photo" or "document".
export function materialMessages(
  languageName: string,
  whoTheyAre: string,
  kind: string,
  text: string,
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<who_they_are>
${whoTheyAre}
</who_they_are>
<their_work>
${text}
</their_work>

<their_work> is what stands in a ${kind} that this person sent to show their own work. <who_they_are> only helps you to understand it. Another writer will only see your notes.
- notes: up to ${MOST_NOTES} facts about this person and their work that stand in <their_work>, the most concrete ones first: what they made or offer, for whom, at what price, how they do it, what came out of it, what is still missing. One full sentence each, in the person's own voice with "I", clear to somebody who sees only that sentence, with every name of a product or place, number, price and date in it as it stands there. Other people appear by their role. A page that shows nothing about this person or their work gives an empty list.`,
    },
  ];
}
