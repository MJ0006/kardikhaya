// Finds the pauses between sentences, so that each piece of a recording holds one language.

export const LOOK_MS = 100;
const QUIET_MS = 500;
const MIN_PIECE_MS = 2_000;
const MIN_SPEECH = 0.01;

// Give it the loudness of the last moment every LOOK_MS. It says true when the piece can end here.
export function pauseFinder(): (loudness: number) => boolean {
  let loudest = 0;
  let quiet = 0;
  let length = 0;

  return (loudness) => {
    length += LOOK_MS;
    loudest = Math.max(loudest, loudness);
    quiet = loudness < loudest * 0.15 ? quiet + LOOK_MS : 0;
    return loudest >= MIN_SPEECH && length >= MIN_PIECE_MS && quiet >= QUIET_MS;
  };
}
