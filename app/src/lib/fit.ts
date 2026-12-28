// The limits of the apps where the texts are posted.
export const LIMITS = {
  x_post: 280,
  x_thread: 280,
  threads: 500,
  instagram_caption: 600,
  image_text: 120,
} as const;

// X counts letters like this one by one, and every other sign, such as ₹, as two.
const LIGHT = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];

export function xLength(text: string): number {
  return [...text.normalize("NFC")].reduce((sum, sign) => {
    const code = sign.codePointAt(0)!;
    return sum + (LIGHT.some(([from, to]) => code >= from && code <= to) ? 1 : 2);
  }, 0);
}

// Whole sentences as long as they fit, or whole words when the first sentence is too long already.
export function cutTo(limit: number, text: string): string {
  if (xLength(text) <= limit) return text;
  for (const pieces of [text.match(/[^.!?।॥]+[.!?।॥]*\s*/g) ?? [], text.split(/(?<=\s)/)]) {
    let kept = "";
    for (const piece of pieces) {
      if (xLength((kept + piece).trimEnd()) > limit) break;
      kept += piece;
    }
    if (kept.trim() !== "") return kept.trim();
  }
  return [...text].slice(0, Math.floor(limit / 2)).join("");
}

export type Shot = { seconds: number; show: string | null; say: string };

// People say about 13 letters in one second.
export const secondsOf = (say: string) => Math.max(2, Math.ceil(say.length / 13));

const MOST_SAID = 1_000;

// What is said goes to the voice in one piece. The first and the last shot matter most.
export function trimShots(shots: Shot[]): Shot[] {
  const left = [...shots];
  const said = () => left.reduce((sum, { say }) => sum + say.length, 0);
  while (left.length > 1 && said() > MOST_SAID) left.splice(-2, 1);
  return left.map((shot) => ({ ...shot, say: cutTo(MOST_SAID, shot.say) }));
}
