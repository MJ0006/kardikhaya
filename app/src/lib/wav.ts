// The recording of the voice as Sarvam wants it: WAV, one channel, 16 bits.
const RATE = 24_000;
const HEAD = 44;

// Sarvam copies a voice from 10 to 15 seconds, and refuses longer ones.
export const MIN_VOICE_S = 10;
export const MOST_VOICE_S = 15;

export function wavOf(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEAD + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => [...text].forEach((sign, i) => view.setUint8(at + i, sign.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((height, i) => view.setInt16(HEAD + i * 2, Math.max(-1, Math.min(1, height)) * 32_767, true));
  return bytes;
}

// How long a file made by wavOf is. null for every other file.
export function wavSeconds(bytes: Uint8Array): number | null {
  if (bytes.length <= HEAD) return null;
  const own = wavOf(new Float32Array(0));
  // The two lengths in the head differ from file to file.
  const isOurs = own.every((byte, i) => (i >= 4 && i < 8) || i >= 40 || byte === bytes[i]);
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(40, true);
  return isOurs && length === bytes.length - HEAD ? length / 2 / RATE : null;
}

// Only in the browser. Gives null when nobody can be heard.
export async function toWav(recording: Blob): Promise<Blob | null> {
  // Any sound that the browser can play, turned into one channel at our rate, and never more than Sarvam takes.
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await recording.arrayBuffer());
  const context = new OfflineAudioContext(1, Math.min(sound.length, MOST_VOICE_S * RATE), RATE);
  const source = context.createBufferSource();
  source.buffer = sound;
  source.connect(context.destination);
  source.start();
  const samples = (await context.startRendering()).getChannelData(0);
  const isLoud = samples.some((height) => Math.abs(height) > 0.05);
  return isLoud ? new Blob([wavOf(samples)], { type: "audio/wav" }) : null;
}
