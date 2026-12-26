import type { Round } from "@/lib/interview";
import en from "@/messages/en.json";

export const roundNames: Record<Round, string> = {
  basics: en.roundBasics,
  depth: en.roundDepth,
  open: en.roundOpen,
  weak: en.roundWeak,
  direction: en.roundDirection,
};
