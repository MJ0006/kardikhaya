import type { Idea, Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import { decide, decideAll } from "./sarvam";

// video: the id of a video on YouTube.
export type Page = { title: string; url: string; video?: string };

// The text model does not see it when an idea repeats an earlier lesson or what already brought nothing, or only names a task. Prism does.
export async function pickIdeas(
  userId: string | null,
  ideas: Idea[],
  tried: string[],
  pastTopics: string[],
): Promise<Idea[]> {
  const scores = await decideAll(
    userId,
    {
      already_tried_without_success: tried,
      already_learned: pastTopics,
      ideas: numbered(ideas.map((idea) => `${idea.title}: ${idea.learn}`)),
    },
    ideas.flatMap((_, i) => [
      {
        question: `Does idea ${i + 1} have the person do again what is in already_tried_without_success?`,
        criteria: [
          "No, it is something else.",
          "Partly, it is a better way of doing the same thing.",
          "Yes, it is the same thing again.",
        ],
      },
      {
        question: `Does idea ${i + 1} teach again what a lesson in already_learned taught?`,
        criteria: [
          "No, it teaches something else.",
          "Partly, it goes on from there.",
          "Yes, it is the same lesson again.",
        ],
      },
      {
        question: `Does idea ${i + 1} teach a skill that a teacher could explain in several steps?`,
        criteria: [
          "No, it only says what to post, make, list or send.",
          "Partly.",
          "Yes, it names a way of doing something well.",
        ],
      },
    ]),
  );
  return threeBest(ideas, scores);
}

// scores holds three numbers for each idea: does it repeat what failed, does it repeat a lesson, does it teach a skill.
export function threeBest<T>(ideas: T[], scores: number[]): T[] {
  const rank = (i: number) => {
    const [failed, learned, skill] = scores.slice(3 * i, 3 * i + 3);
    if (failed >= 1.3 || learned >= 1.3) return 2;
    return skill < 1 ? 1 : 0;
  };
  return ideas
    .map((idea, i) => ({ idea, rank: rank(i) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .map(({ idea }) => idea);
}

// Our code can count again, but not see that hours were added to rupees, or that the price of a painting became the price of an hour.
export async function misusesNumbers(
  userId: string | null,
  topic: Topic,
  example: string,
): Promise<boolean> {
  const scores = await decideAll(
    userId,
    { project: topic.about.experience, lesson: topic.title, example },
    [
      {
        question:
          "Does the example add hours to money, or use one number for something that it does not stand for, such as a price of a finished piece as a price of an hour?",
        criteria: ["No, every number is used for what it is.", "Perhaps.", "Yes."],
      },
      {
        question:
          "Does the example count a fact from project wrongly, for example by dividing or multiplying a price that is already the price of one piece, or by taking it as the price of an hour?",
        criteria: ["No.", "Perhaps.", "Yes."],
      },
    ],
  );
  // 9 examples with this fault scored 1.5 to 3.3 on both together, 16 without it 0.1 to 1.2.
  return scores[0] + scores[1] >= 1.4;
}

// "50 new customers will come", "it saves 1 hour each week": whoever sends such an example tells others something untrue.
export async function inventsResults(
  userId: string | null,
  { about }: Topic,
  example: string,
): Promise<boolean> {
  const scores = await decideAll(
    userId,
    { known_about_this_person: { experience: about.experience, for_whom: about.for_whom }, example },
    [
      {
        question:
          "Does the example state a success, a number of customers or a result of this person's work that is not in known_about_this_person?",
        criteria: ["No.", "Perhaps.", "Yes."],
      },
      {
        question:
          "Would this person tell somebody something untrue about their work if they used the example as it stands?",
        criteria: ["No.", "Perhaps.", "Yes."],
      },
    ],
  );
  // 3 examples with this fault scored 2.1 to 3.3 on both together, 23 without it 0.2 to 1.6.
  return scores[0] + scores[1] >= 1.8;
}

// A customer's reply or a whole new app cannot be had in half an hour.
export async function isTooMuch(
  userId: string | null,
  { task, steps, done_when }: Pick<Lesson, "task" | "steps" | "done_when">,
): Promise<boolean> {
  const { score } = await decide(
    userId,
    { task, steps, finished_when: done_when },
    "Can this person finish all of this alone in about 30 minutes today, without waiting for somebody's answer?",
    ["Yes.", "Perhaps.", "No."],
  );
  // "1 saved review from a couple" and "Build 1 ai app today" scored 1.2 to 1.7, tasks for one sitting 0.1 to 1.1.
  return score >= 1.2;
}

// "Post 1 update in the community" had the task "take a photo of your workflow", and whoever posted the update was sent back.
export async function strays(
  userId: string | null,
  { title }: Topic,
  { task, steps, done_when }: Pick<Lesson, "task" | "steps" | "done_when">,
): Promise<boolean> {
  const { score } = await decide(
    userId,
    { title, task, steps, finished_when: done_when },
    "Somebody chose title and does task with its steps. Have they then done what title says?",
    ["No, they have done something else.", "Partly, they have done a piece of it or made it ready.", "Yes."],
  );
  // In 49 lessons, tasks about something else scored 0.1 to 0.8, a smaller piece of the title 0.8 and more.
  return score < 0.8;
}

function numbered(texts: string[]): Record<string, string> {
  return Object.fromEntries(texts.map((text, i) => [i + 1, text]));
}
