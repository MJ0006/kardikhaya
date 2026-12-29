import { afterEach, beforeEach, expect, test, vi } from "vitest";

const judge = vi.fn();
vi.mock("./sarvam", () => ({ judge, askJson: vi.fn() }));
vi.mock("./supabase/admin", () => ({ createAdminClient: vi.fn() }));

const { hasPhoneCoach, indianNumber, isDaytime, isOurNote, isStopped, noteFor, stopMark, wantsNoCalls } = await import("./phone");
const { callHello } = await import("./prompts/call-hello");

beforeEach(() => vi.stubEnv("COACH_SECRET", "a secret for the test"));
afterEach(() => {
  vi.unstubAllEnvs();
  judge.mockReset();
});

test("Mobile numbers in India, in every usual way, and nothing else", () => {
  for (const text of ["9845012345", "+91 98450 12345", "098450-12345", "(+91) 98450.12345", "919845012345"]) {
    expect(indianNumber(text)).toBe("+919845012345");
  }
  for (const text of ["", "12345", "5845012345", "+1 415 555 0100", "98450123456", "call me", "98450 12345 or 98450 12346", " ".repeat(100_000)]) {
    expect(indianNumber(text)).toBeNull();
  }
});

test("Nobody is called between 9 in the evening and 9 in the morning in India", () => {
  expect(isDaytime(new Date("2026-12-29T03:29:00Z"))).toBe(false);
  expect(isDaytime(new Date("2026-12-29T03:30:00Z"))).toBe(true);
  expect(isDaytime(new Date("2026-12-29T15:29:00Z"))).toBe(true);
  expect(isDaytime(new Date("2026-12-29T15:30:00Z"))).toBe(false);
});

test("Only our own signature opens the result of a call", () => {
  const note = noteFor("user-1", 3, "+919845012345");
  expect(isOurNote(note)).toBe(true);
  expect(JSON.stringify(note)).not.toContain("9845012345");
  expect(isOurNote({ ...note, user: "user-2" })).toBe(false);
  expect(isOurNote({ ...note, day: 4 })).toBe(false);
  expect(isOurNote({ ...note, sign: "" })).toBe(false);
  for (const wrong of [null, undefined, "x", {}, []]) expect(isOurNote(wrong)).toBe(false);
  // Without a secret everybody could work out the signature.
  vi.stubEnv("COACH_SECRET", "");
  expect(isOurNote(noteFor("user-1", 3, "+919845012345"))).toBe(false);
});

test("A stopped number leaves only a mark that nobody can read", () => {
  const mark = stopMark("+919845012345");
  expect(isStopped(mark)).toBe(true);
  expect(mark).not.toContain("98450");
  expect(isStopped("+919845012345")).toBe(false);
  expect(isStopped(null)).toBe(false);
});

test("Stop is heard in all languages without any AI", async () => {
  const person = (content: string) => [{ role: "assistant", content: "Hello" }, { role: "user", content }];
  for (const text of ["Stop", "please stop calling", "स्टॉप", "স্টপ", "સ્ટોપ", "ಸ್ಟಾಪ್", "സ്റ്റോപ്പ്", "ଷ୍ଟପ୍", "ਸਟਾਪ", "ஸ்டாப்", "స్టాప్"]) {
    expect(await wantsNoCalls(person(text))).toBe(true);
  }
  expect(judge).not.toHaveBeenCalled();
  // The greeting itself says the word, but only what the person says counts.
  expect(await wantsNoCalls([{ role: "assistant", content: callHello["en-IN"] }])).toBe(false);
  judge.mockResolvedValueOnce({ no_calls: { type: "noul", noul: 0.9 } });
  expect(await wantsNoCalls(person("Wrong number, who is this?"))).toBe(true);
  judge.mockResolvedValueOnce({ no_calls: { type: "noul", noul: 0.1 } });
  expect(await wantsNoCalls(person("Yes, I have finished the bus stand poster"))).toBe(false);
  // Asked without the person, so that it also works when they have no credits left.
  expect(judge.mock.calls[0][0]).toBeNull();
});

test("Every greeting says who calls and how to stop it", () => {
  for (const text of Object.values(callHello)) {
    expect(text).toContain("KarDikhaya");
    expect(text).toContain("AI");
    expect(text).toMatch(/stop|स्टॉप|স্টপ|સ્ટોપ|ಸ್ಟಾಪ್|സ്റ്റോപ്പ്|ଷ୍ଟପ୍|ਸਟਾਪ|ஸ்டாப்|స్టాప్/);
  }
});

test("Without all its settings there are no calls", () => {
  for (const name of ["COACH_API_KEY", "COACH_ORG", "COACH_WORKSPACE", "COACH_APP", "COACH_VERSION", "COACH_CONNECTION", "COACH_NUMBER", "VERCEL_PROJECT_PRODUCTION_URL"]) vi.stubEnv(name, "x");
  expect(hasPhoneCoach()).toBe(true);
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  expect(hasPhoneCoach()).toBe(false);
});
