import { verdict } from "./days";
import { isPhoto, type SentFile } from "./file-types";
import { hasOtherLetters } from "./languages";
import { condense } from "./notes";
import {
  feedbackMessages,
  feedbackSchema,
  PHOTO_HEAD,
  toFeedback,
  type Feedback,
  type Judged,
  type RawFeedback,
} from "./prompts/feedback";
import type { Topic } from "./prompts/ideas";
import type { Lesson } from "./prompts/lesson";
import { readFile } from "./read-file";
import { askJson, judge } from "./sarvam";
import { readPage } from "./treg";

export type Work = {
  submission: string | null;
  link: string | null;
  own_task: string | null;
  files: SentFile[];
};

const PAGE_LENGTH = 3_000;
// An emoji that is cut in half is a text that the database refuses.
const firstPart = (text: string) => text.slice(0, PAGE_LENGTH).toWellFormed();

// Everything they sent, as one text. null when there is nothing that we can read. A file that was read before is not read and paid again.
export async function readWork(
  userId: string,
  languageName: string,
  task: string,
  { submission, link, files }: Work,
): Promise<{ evidence: string | null; files: SentFile[]; unread: boolean; unread_file: boolean }> {
  const [notes, page, read] = await Promise.all([
    submission ? condense(userId, submission, task, languageName) : null,
    link ? readPage(userId, link) : null,
    Promise.all(
      files.map(async (file) => {
        const text = file.text ?? (await readFile(userId, file));
        // It is kept with the day, and one Word file had 560,000 characters.
        return { ...file, text: text && firstPart(text) };
      }),
    ),
  ]);
  const parts = [
    notes ?? submission,
    page && `Web page ${link}:\n${firstPart(page)}`,
    ...read.map(
      ({ path, name, text }) =>
        text && `${isPhoto(path) ? PHOTO_HEAD : `Document ${name}:`}\n${text}`,
    ),
  ];
  return {
    evidence: parts.filter(Boolean).join("\n\n") || null,
    files: read,
    unread: link !== null && page === null,
    unread_file: read.some((file) => file.text === null),
  };
}

// One wide question ("Was the task applied?") let "Done." and the copied task pass in 11 of 34 tests. Two narrow ones found all of them.
export async function judgeWork(
  userId: string | null,
  topic: Topic,
  lesson: Lesson,
  ownTask: string | null,
  evidence: string,
): Promise<Judged> {
  const name = ownTask === null ? "the task" : "own_task";
  const answers = await judge(
    userId,
    {
      learned: topic.learn,
      lesson: topic.title,
      ...(ownTask === null
        ? { task: lesson.task, done_when: lesson.done_when }
        : { task_of_the_lesson: lesson.task, own_task: ownTask }),
      what_they_sent: evidence,
    },
    {
      did: {
        type: "noul",
        instructions:
          `Does what_they_sent tell or show something concrete that this person already did for ${name}?`,
      },
      how_far: {
        type: "score",
        instructions: `What does what_they_sent show about ${name}?`,
        criteria: [
          "Nothing of the task is done yet, or nothing in it shows what they did.",
          "They began the task or did a part of it, and tell something about it.",
          "They did the task and tell or show what came out.",
        ],
      },
      stuck: {
        type: "noul",
        instructions:
          "Does this person ask a question in what_they_sent, or tell what stopped them or what they do not understand?",
      },
      ...(ownTask !== null && {
        practises: {
          type: "score" as const,
          instructions: "Can this person practise something from the lesson with own_task?",
          criteria: ["No.", "A part of it, or something similar.", "Yes."],
        },
      }),
    },
  );
  const { did, how_far, stuck, practises } = answers;
  if (did?.type !== "noul" || how_far?.type !== "score") {
    throw new Error("Unexpected decision answer type");
  }
  // Unrelated tasks scored 0.95 and more here, related ones 0.72 at most.
  const offTopic = practises?.type === "score" && (practises.probabilities["0"] ?? 0) >= 0.85;
  const { probabilities } = how_far;
  return {
    applied: offTopic
      ? "off topic"
      : verdict(did.noul, probabilities["1"] ?? 0, probabilities["2"] ?? 0),
    stuck: stuck?.type === "noul" && stuck.noul >= 0.5,
  };
}

const FAULTS = [
  "Does feedback say that this person did, said, wrote or reached something that what_they_sent does not say?",
  "Does fix ask for something that what_they_sent shows as done already?",
  "Is there a mistake in feedback, such as a wrong sum or two things mixed up?",
];
// All three together, from 0 to 3.
const FAULTY = 1;

// The text model does not notice when it praises something that nobody did, or asks for what is there already. Prism does.
export async function faultsIn(
  userId: string | null,
  task: string,
  evidence: string,
  feedback: Pick<Feedback, "worked" | "fix" | "next_focus">,
): Promise<number> {
  const answers = await judge(
    userId,
    { task, what_they_sent: evidence, feedback },
    Object.fromEntries(FAULTS.map((instructions, i) => [`q${i}`, { type: "noul", instructions }])),
  );
  return Object.values(answers).reduce((sum, a) => sum + (a.type === "noul" ? a.noul : 0), 0);
}

// Written up to three times, and the version with the fewest faults counts.
export async function writeFeedback(
  userId: string | null,
  languageName: string,
  topic: Topic,
  lesson: Lesson,
  ownTask: string | null,
  evidence: string,
  judged: Judged,
): Promise<Pick<Feedback, "worked" | "fix" | "next_focus">> {
  const write = async () =>
    toFeedback(
      await askJson<RawFeedback>(
        userId,
        "feedback",
        feedbackSchema(judged, evidence),
        feedbackMessages(languageName, topic, lesson, ownTask, evidence, judged),
      ),
    );
  const task = ownTask ?? lesson.task;
  const faultsOf = async (feedback: Awaited<ReturnType<typeof write>>) => {
    // Hindi in an English answer. A sentence that they wrote may have other letters.
    const own = Object.values(feedback).join(" ").replace(/“[^”]*”/g, "");
    if (hasOtherLetters(languageName, own)) return FAULTS.length;
    return faultsIn(userId, task, evidence, feedback);
  };
  let best = await write();
  try {
    let faults = await faultsOf(best);
    for (let again = 0; again < 2 && faults >= FAULTY; again++) {
      const next = await write();
      const nextFaults = await faultsOf(next);
      if (nextFaults < faults) [best, faults] = [next, nextFaults];
    }
  } catch (error) {
    // Without the check, the feedback counts as it is.
    console.error(error);
  }
  return best;
}
