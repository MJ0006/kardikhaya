import type { SarvamAI } from "sarvamai";
import { system } from "./common";
import type { BrandMap, Profile } from "./profile";

export type Idea = {
  gap: string;
  learn: string;
  title: string;
  why_you: string;
  pillar: string;
  subtopic: string;
  search_phrase: string;
};

export function ideasSchema(pillarNames: string[], gaps: string[]) {
  return {
    type: "object",
    properties: {
      ideas: {
        type: "array",
        minItems: 3,
        maxItems: 3,
        items: {
          type: "object",
          properties: {
            gap: { type: "string", enum: gaps },
            learn: { type: "string" },
            title: { type: "string" },
            why_you: { type: "string" },
            pillar: { type: "string", enum: pillarNames },
            subtopic: { type: "string" },
            search_phrase: { type: "string" },
          },
          required: [
            "gap",
            "learn",
            "title",
            "why_you",
            "pillar",
            "subtopic",
            "search_phrase",
          ],
          additionalProperties: false,
        },
      },
    },
    required: ["ideas"],
    additionalProperties: false,
  };
}

export function ideasMessages(
  languageName: string,
  profile: Profile,
  map: BrandMap,
  pastTopics: string[],
  lastFeedback: string | null,
  webTitles: string[],
): SarvamAI.ChatCompletionRequestMessage[] {
  const pastBlock = pastTopics.length > 0 ? pastTopics.join("\n") : "(none)";
  const webBlock =
    webTitles.length > 0
      ? webTitles.map((t, i) => `${i + 1}. ${t}`).join("\n")
      : "(none)";

  return [
    system(languageName),
    {
      role: "user",
      content: `<profile>
${JSON.stringify(profile)}
</profile>
<map>
${JSON.stringify(map)}
</map>
<past_topics>
${pastBlock}
</past_topics>
<last_feedback>
${lastFeedback ?? "(none)"}
</last_feedback>
<web_titles>
${webBlock}
</web_titles>

Suggest exactly 3 ideas.
- Each idea is one thing to learn and use in one sitting, with what they already have.
- gap: the gap from the profile that this idea works on. The first idea works on the gap that blocks their goal most. Someone who can already make the thing, but cannot sell, show or explain it, needs selling, showing or explaining, not more making.
- learn: the method they will learn, in 4 to 12 words. It must be new to them: never something in known or experience, and never something their own tools already do for them.
- title: 5 to 10 words that name the concrete thing and one detail of their own work. Never write "Introduction to", "Basics of" or "Tips for".
- why_you: one sentence with a specific detail from their answers or profile.
- search_phrase: 3 to 8 English words that find a tutorial for it.
- The 3 ideas must use at least two different pillars from the map, and differ from each other and from past_topics.
- Use a web title only when it truly fits.
- Before answering, test each idea: if it would suit another person in the same field without changing a word, replace it.`,
    },
  ];
}
