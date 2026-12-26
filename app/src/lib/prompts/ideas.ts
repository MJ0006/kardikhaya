import type { SarvamAI } from "sarvamai";
import { system } from "./common";
import {
  projectLabel,
  type BrandMap,
  type Profile,
  type Project,
} from "./profile";

export type Idea = {
  gap: string;
  project: string;
  learn: string;
  title: string;
  why_you: string;
  pillar: string;
  subtopic: string;
  trade: string;
  search_phrase: string;
};

export function ideasSchema(
  pillarNames: string[],
  gaps: string[],
  projects: Project[],
) {
  return {
    type: "object",
    properties: {
      ideas: {
        type: "array",
        minItems: 5,
        maxItems: 5,
        items: {
          type: "object",
          properties: {
            gap: { type: "string", enum: gaps },
            project: { type: "string", enum: projects.map(projectLabel) },
            learn: { type: "string" },
            title: { type: "string" },
            why_you: { type: "string" },
            pillar: { type: "string", enum: pillarNames },
            subtopic: { type: "string" },
            trade: { type: "string" },
            search_phrase: { type: "string" },
          },
          required: [
            "gap",
            "project",
            "learn",
            "title",
            "why_you",
            "pillar",
            "subtopic",
            "trade",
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

Suggest exactly 5 ideas, the best first.
- Each idea is one thing to learn and use in one sitting, with what they already have.
- gap: the gap from the profile that this idea works on. The first idea is for the people in who_you_help, and works on the gap that blocks their goal most. Someone who can already make the thing, but cannot sell, show or explain it, needs selling, showing or explaining, not more making.
- project: the one project from the profile that this idea is for, with its people. When the gap is about certain people, choose the project for those people. learn, title and why_you name no other project, and nothing made for one project is ever reworked for the people of another.
- learn: the method they will learn, in 4 to 12 words. It must be new to them: never something in known or in their experience, never something they have already made, written, offered or decided, never something their own tools already do for them, and never what is in tried, because that brought them nothing.
- title: 5 to 10 words that name the concrete thing and one detail from the experience of this project. Never write "Introduction to", "Basics of" or "Tips for".
- why_you: one sentence with a specific detail from the experience of this project.
- trade: the trade of this person in this project, in 1 to 3 English words, such as SEO, tailoring or backend development. Never the trade of their customers.
- search_phrase: 2 to 6 English words that name the method in learn, as someone would type them to find a tutorial. Never their customers, places or tools.
- The 5 ideas must use at least two different pillars from the map, and differ from each other and from past_topics.
- Use a web title only when it truly fits.
- Before answering, test each idea: if it would suit another person in the same field without changing a word, replace it.`,
    },
  ];
}
