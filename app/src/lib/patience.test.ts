import { expect, test } from "vitest";
import { patience, WAIT_MS } from "./patience";

const PIECE_MS = 30;
const piece = (height: number) => new Uint8Array(new Int16Array(480).fill(height).buffer);
const heightOf = (sound: Uint8Array) => new Int16Array(sound.buffer)[0];

// Speaks and pauses: [height, ms] one after the other. Gives back what went out in each part.
function talk(parts: [number, number][], coachSpeaks = false) {
  const next = patience();
  return parts.map(([height, ms]) => {
    const out: Uint8Array[] = [];
    for (let i = 0; i < ms / PIECE_MS; i++) out.push(...next(piece(height), coachSpeaks));
    return out;
  });
}
const quietMs = (out: Uint8Array[]) => out.filter((sound) => heightOf(sound) < 250).length * PIECE_MS;

test("a pause to think does not reach Sarvam as the end", () => {
  const [, pause, rest] = talk([[3000, 900], [10, 1500], [3000, 900]]);
  expect(quietMs(pause) + quietMs(rest)).toBeLessThan(300);
  expect(rest.filter((sound) => heightOf(sound) === 3000)).toHaveLength(30);
});

test("every word goes out at once", () => {
  const next = patience();
  for (let i = 0; i < 20; i++) expect(next(piece(3000), false)).toHaveLength(1);
});

test("after the wait the whole silence goes out, and from then on every piece", () => {
  const [, silence, more] = talk([[3000, 900], [10, WAIT_MS], [10, 900]]);
  expect(quietMs(silence)).toBeGreaterThanOrEqual(WAIT_MS);
  expect(more).toHaveLength(30);
});

test("before the first word nothing is kept back", () => {
  expect(talk([[10, 3000]])[0]).toHaveLength(100);
});

test("while the coach speaks nothing is kept back", () => {
  const [voice, silence] = talk([[3000, 300], [10, 900]], true);
  expect([voice.length, silence.length]).toEqual([10, 30]);
});

test("a noisy room is still a pause, and a soft word after a loud bang is still a word", () => {
  const [, pause] = talk([[5000, 900], [500, 1500]]);
  expect(quietMs(pause) + pause.length).toBeLessThan(10);
  const [, soft] = talk([[30000, 60], [900, 900]]);
  expect(soft).toHaveLength(30);
});
