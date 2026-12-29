import { expect, test } from "vitest";
import { wavOf, wavSeconds } from "./wav";

test("A recording becomes a WAV file of the same length", () => {
  const bytes = wavOf(new Float32Array(24_000 * 12).fill(0.5));
  expect(wavSeconds(bytes)).toBe(12);
  expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("RIFF");
  expect(new DataView(bytes.buffer).getInt16(44, true)).toBe(16383);
  // Louder than possible is cut, and does not turn over into the opposite.
  expect(new DataView(wavOf(new Float32Array([2, -2])).buffer).getInt16(44, true)).toBe(32767);
});

test("Only our own files pass: no other sound, no cut file, no wrong length", () => {
  const good = wavOf(new Float32Array(24_000));
  expect(wavSeconds(good.slice(0, 30_000))).toBeNull();
  expect(wavSeconds(good.slice(0, 44))).toBeNull();
  expect(wavSeconds(new Uint8Array(0))).toBeNull();
  expect(wavSeconds(new TextEncoder().encode("ID3".padEnd(5_000, "x")))).toBeNull();
  const stereo = good.slice();
  stereo[22] = 2;
  expect(wavSeconds(stereo)).toBeNull();
});
