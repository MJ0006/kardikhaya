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

// Keeps a copy of its project, because a new profile can name the projects differently.
// first_title: what the idea was called before a change of language or a corrected fact, so that it does not come back as a new one.
// own: they typed the title themselves.
export type Topic = Idea & { about: Project; first_title?: string; own?: boolean };

export function withProject(idea: Idea, projects: Project[]): Topic {
  const about = projects.find((p) => projectLabel(p) === idea.project);
  return { ...idea, about: about ?? projects[0] };
}

// Ideas lead on from what is finished, never back to it.
const withoutFinished = ({ marks, ...map }: BrandMap): BrandMap => ({
  ...map,
  next_steps: map.next_steps.filter((step) => !marks?.done.some((mark) => mark.step === step)),
});

export function ideasSchema(
  pillarNames: string[],
  gaps: string[],
  projects: Project[],
  count: number,
) {
  return {
    type: "object",
    properties: {
      ideas: {
        type: "array",
        minItems: count,
        maxItems: count,
        items: {
          type: "object",
          properties: {
            gap: { type: "string", enum: [...new Set(gaps)] },
            project: { type: "string", enum: [...new Set(projects.map(projectLabel))] },
            learn: { type: "string" },
            title: { type: "string" },
            why_you: { type: "string" },
            pillar: { type: "string", enum: [...new Set(pillarNames)] },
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

const FIELD_RULES = `- learn: the method they will learn, in 4 to 12 words. Not what they will make or post, but the skill behind it: how to do that well. It must be new to them: never something in known or in their experience, never something they have already made, written, offered or decided, never something their own tools already do for them, and never what is in tried, because that brought them nothing.
- title: 5 to 10 words that name the concrete thing and one detail from the experience of this project. Never write "Introduction to", "Basics of" or "Tips for".
- why_you: one sentence with a specific detail from the experience of this project.
- trade: the trade of this person in this project, in 1 to 3 English words, as it would stand on their business card, and the same for all ideas of one project. Never the trade of their customers.
- search_phrase: 2 to 6 English words that name the method in learn, as someone would type them to find a tutorial. Never their customers, places or tools.`;

// Turns what somebody typed into a topic like the others. Uses ideasSchema with a count of 1.
export function ownTopicMessages(
  languageName: string,
  profile: Profile | null,
  map: BrandMap | null,
  wish: string,
): SarvamAI.ChatCompletionRequestMessage[] {
  return [
    system(languageName),
    {
      role: "user",
      content: `<profile>
${profile ? JSON.stringify(profile) : "(it has nothing to do with this wish)"}
</profile>
<map>
${map ? JSON.stringify(withoutFinished(map)) : "(none)"}
</map>
<wish>${wish}</wish>

This person wants to learn what is in <wish> today. Make exactly 1 idea out of it. It is about their wish and nothing else.
- learn: one method that answers the wish and fits into one sitting, in 4 to 12 words. When the wish is wide, take its first useful part. When it asks what to invest in, the method is how to check that yourself.
- project: the project from the profile that this helps most. gap: the gap that comes closest.
- pillar: the main topic of the map that comes closest.
- title: the wish in 3 to 10 words.
- why_you: one sentence on how it helps them, with a detail from the profile only if the wish is about that part of their life.
- trade: the line of work that the wish belongs to, in 1 to 3 English words.
- search_phrase: 2 to 6 English words that name the method in learn, as someone would type them to find a tutorial.`,
    },
  ];
}

export function ideasMessages(
  languageName: string,
  profile: Profile,
  map: BrandMap,
  pastTopics: string[],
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
${JSON.stringify(withoutFinished(map))}
</map>
<past_topics>
${pastBlock}
</past_topics>
<web_titles>
${webBlock}
</web_titles>

Suggest exactly 5 ideas, the best first.
- Each idea is one thing to learn and use in one sitting, with what they already have.
- gap: the gap from the profile that this idea works on. The first idea is for the people in who_you_help, and works on the gap that blocks their goal most. Someone who can already make the thing, but cannot sell, show or explain it, needs selling, showing or explaining, not more making.
- project: the one project from the profile that this idea is for, with its people. When the gap is about certain people, choose the project for those people. learn, title and why_you name no other project, and nothing made for one project is ever reworked for the people of another.
${FIELD_RULES}
- No idea picks an investment for anybody or gets people to put money in. About coins, shares or funds, an idea teaches how to check them, so that everyone decides alone.
- The 5 ideas must use at least two different pillars from the map, and differ from each other and from past_topics.
- Use a web title only when it truly fits.
- Before answering, test each idea: if it would suit another person in the same field without changing a word, replace it.`,
    },
  ];
}
