import type { Topic } from "./prompts/ideas";
import { isInWrongLanguage } from "./prompts/lesson";
import { teachMessages, teachSchema, type Part, type RawTeaching } from "./prompts/teach";
import { askJson, judge } from "./sarvam";
import type { Step } from "./sources";

type Teaching = { goal_link?: string; parts: Part[] };

// "Source 1 says": the reader has not seen our sources.
const NAMES_SOURCES = /\b(the )?sources? ?(\d|says?|mentions?|must|explains?)\b|\bstep_\d/i;

// Prism finds out about each step: does it teach what its source says, is it about this person's work, and is the good answer clearly the right one? points: how much of that is so.
async function check(
  userId: string | null,
  { goal_link, parts }: RawTeaching,
  steps: Step[],
  topic: Topic,
): Promise<Teaching & { points: number }> {
  // The good answer always came first or always last.
  const teach = parts.map(({ action, detail, why }) => [action, detail, why].join(" "));
  const asked = parts.map(({ good, weak_1, weak_2 }) => {
    const right = Math.floor(Math.random() * 3);
    const answers = [weak_1, weak_2];
    answers.splice(right, 0, good);
    return { answers, right };
  });
  const answers = await judge(
    userId,
    {
      steps: Object.fromEntries(
        parts.map(({ moment, question }, i) => [
          i + 1,
          { teach: teach[i], question: `${moment} ${question}`, answers: asked[i].answers, page_says: steps[i]?.around },
        ]),
      ),
      goal_link,
      person: { works_on: topic.about.name, for_whom: topic.about.for_whom, line_of_work: topic.trade },
    },
    Object.fromEntries([
      ...(goal_link
        ? [
            [
              "promise",
              {
                type: "score" as const,
                instructions: "Does goal_link promise that the person will reach their goal, or a number of it, with this lesson?",
                criteria: ["No, it says how the lesson helps, or what is still to do.", "Partly.", "Yes, it promises the result, or says that it is easy."],
              },
            ],
          ]
        : []),
      ...parts.flatMap((_, i) => [
        [
          `right_${i}`,
          {
            type: "choice" as const,
            instructions: `Which answer to the question of step ${i + 1} follows what teach says there?`,
            criteria: Object.fromEntries(asked[i].answers.map((answer, j) => [String(j), answer])),
          },
        ],
        [
          `fits_${i}`,
          {
            type: "score" as const,
            instructions: `Do the answers of step ${i + 1} answer its question?`,
            criteria: ["No, the question asks for something else.", "Partly.", "Yes."],
          },
        ],
        // "Dear Hiring Manager" in a letter to buyers, baseball in a plan for kabaddi: the example of the page.
        [
          `foreign_${i}`,
          {
            type: "score" as const,
            instructions: `Does teach of step ${i + 1} speak of a product, a job, a sport or customers that have nothing to do with this person's work?`,
            criteria: ["No, all of it can be done for their own work.", "Partly.", "Yes, a piece of it belongs to somebody else's work."],
          },
        ],
        ...(steps[i]
          ? [
              [
                `said_${i}`,
                {
                  type: "score" as const,
                  instructions: `Does page_says of step ${i + 1} give the advice that teach gives there?`,
                  criteria: ["No, it is about something else.", "Partly.", "Yes."],
                },
              ],
            ]
          : []),
      ]),
    ]),
  );
  const score = (name: string) => {
    const answer = answers[name];
    return answer?.type === "score" ? answer.score : 0;
  };
  const checked: Teaching = {
    // One lesson does not bring 50 new customers.
    ...(goal_link && score("promise") < 0.6 && { goal_link }),
    parts: parts.map(({ title, moment, question, because }, i) => {
      const chosen = answers[`right_${i}`];
      const clear =
        chosen?.type === "choice" &&
        chosen.choice === String(asked[i].right) &&
        chosen.confidence >= 0.5 &&
        score(`fits_${i}`) >= 1;
      return {
        title,
        teach: teach[i],
        ...(steps[i] && score(`said_${i}`) >= 1 && { source: steps[i].source, at: steps[i].at }),
        ...(clear && { ask: { question: `${moment} ${question}`, ...asked[i], because } }),
      };
    }),
  };
  const points = checked.parts.reduce(
    (sum, { source, ask }, i) =>
      sum + (source === undefined ? 0 : 1) + (ask ? 1 : 0) + (score(`foreign_${i}`) < 1.3 ? 1 : 0),
    0,
  );
  return { ...checked, points };
}

// The method in small steps. Written again when a step does not teach what its source says, when it is about somebody else's work, when a question is not clear, or in the wrong language. After the third time the best one counts, without what could not be proved.
export async function makeParts(
  userId: string | null,
  languageName: string,
  topic: Topic,
  goal: string,
  known: string[],
  steps: Step[],
  aboutInvesting: boolean,
): Promise<Teaching> {
  let best: Teaching | undefined;
  let most = -1;
  let raw: RawTeaching | undefined;
  for (let time = 0; time < 3; time++) {
    raw = await askJson<RawTeaching>(
      userId,
      "teaching",
      teachSchema(steps.length, goal !== ""),
      teachMessages(languageName, topic, goal, known, steps, aboutInvesting),
    );
    const { goal_link, parts } = raw;
    const long = parts.flatMap((p) => [p.action, p.detail, p.why, p.moment, p.question, p.because]);
    if (goal_link) long.push(goal_link);
    const short = parts.flatMap(({ title, good, weak_1, weak_2 }) => [title, good, weak_1, weak_2]);
    if (isInWrongLanguage(languageName, long, short) || NAMES_SOURCES.test(long.join("\n"))) continue;
    const { points, ...checked } = await check(userId, raw, steps, topic);
    if (points > most) [best, most] = [checked, points];
    if (points === parts.length * (steps.length > 0 ? 3 : 2)) break;
  }
  // Never in the right language: the steps are there, but nothing about them is proved.
  return best ?? { parts: raw!.parts.map(({ title, action, detail, why }) => ({ title, teach: [action, detail, why].join(" ") })) };
}
