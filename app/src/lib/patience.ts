// Sarvam takes less than half a second of silence for the end of an answer, also with its longest setting. People need longer to think in the middle of a sentence.
// It counts only the silence that it gets, so this keeps a silence back until it is clear that the person has finished.

// So long a person may be silent before the coach answers.
export const WAIT_MS = 2_000;
// What still goes out of a pause: the end of the last word and the soft start of the next one. Together clearly less than Sarvam's limit.
const AFTER_MS = 120;
const BEFORE_MS = 90;
// The loudness of a voice in 16 bits. What is quiet depends on the person and the room, but only between these two.
const QUIET_MIN = 250;
const QUIET_MAX = 800;

type Sound = Uint8Array<ArrayBufferLike>;

// 16,000 samples a second with 2 bytes each.
const lengthOf = (sound: Sound) => sound.length / 32;

function loudnessOf(sound: Sound): number {
  const samples = new Int16Array(sound.buffer, sound.byteOffset, sound.length >> 1);
  return Math.sqrt(samples.reduce((sum, height) => sum + height * height, 0) / samples.length);
}

// Give it every piece of the microphone. It gives back the pieces that go to Sarvam now.
// coachSpeaks: then nothing is kept back, so that the person can interrupt as before.
export function patience(): (sound: Sound, coachSpeaks: boolean) => Sound[] {
  let loudest = 0;
  let spoke = false;
  let quiet = 0;
  let kept: Sound[] = [];

  const letGo = () => {
    const all = kept;
    kept = [];
    return all;
  };

  return (sound, coachSpeaks) => {
    if (coachSpeaks) {
      spoke = false;
      return [...letGo(), sound];
    }
    const loudness = loudnessOf(sound);
    if (loudness >= Math.min(QUIET_MAX, Math.max(QUIET_MIN, loudest * 0.15))) {
      loudest = Math.max(loudest, loudness);
      spoke = true;
      quiet = 0;
      // The pause itself is left out, or Sarvam would hear it now.
      return [...letGo().slice(-Math.round(BEFORE_MS / lengthOf(sound))), sound];
    }
    quiet += lengthOf(sound);
    if (!spoke || quiet <= AFTER_MS) return [sound];
    kept.push(sound);
    if (quiet < WAIT_MS) return [];
    spoke = false;
    return letGo();
  };
}
