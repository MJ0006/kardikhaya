import type { Answer, Round } from "@/lib/interview";
import en from "@/messages/en.json";

// Where each round stands in the interview.
export const ROUNDS = 4;
export const roundNumber: Record<Round, number> = { basics: 1, depth: 2, open: 2, weak: 3, direction: 4 };

export const roundNames: Record<Round, string> = {
  basics: en.roundBasics,
  depth: en.roundDepth,
  open: en.roundOpen,
  weak: en.roundWeak,
  direction: en.roundDirection,
};

// The round they are in, also for a question that still waits for its answer.
export const roundReached = (answers: Pick<Answer, "round">[]): Round =>
  answers.reduce<Round>((last, { round }) => (roundNumber[round] >= roundNumber[last] ? round : last), "basics");
