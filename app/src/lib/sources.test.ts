import { describe, expect, it } from "vitest";
import { findQuote, plain, videoOf } from "./sources";

describe("videoOf", () => {
  it("knows every way to write the address of one video", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=3zJ7Y9lpdjA",
      "https://m.youtube.com/watch?app=desktop&v=3zJ7Y9lpdjA&t=62s",
      "https://youtu.be/3zJ7Y9lpdjA?si=x",
      "http://youtube.com/shorts/3zJ7Y9lpdjA",
    ]) expect(videoOf(url)).toBe("3zJ7Y9lpdjA");
  });

  it("leaves channels, lists and other pages alone", () => {
    for (const url of [
      "https://www.youtube.com/@howaitools",
      "https://www.youtube.com/playlist?list=PLCTo1pVEZ5UKg",
      "https://example.com/watch?v=3zJ7Y9lpdjA",
      "https://example.com/?u=https://youtu.be/3zJ7Y9lpdjA",
    ]) expect(videoOf(url)).toBeUndefined();
  });
});

describe("findQuote", () => {
  const page = { title: "", url: "", text: "Be brief. Your first email should be 3–5 sentences long, and it has one question." };

  it("finds the words of a page, whatever stands between them", () => {
    expect(findQuote("your first email should be **3-5 sentences** long", page)?.around).toContain("Your first email");
  });

  it("does not take words that the page never said", () => {
    expect(findQuote("Your first email should be 10 sentences long", page)).toBeNull();
    expect(findQuote("first email", page)).toBeNull();
    expect(findQuote("", page)).toBeNull();
  });

  it("knows the second of a video, also when a sentence runs over two lines", () => {
    const lines = [
      { text: "Hello and welcome.", start: 0 },
      { text: "First you wipe", start: 41.6 },
      { text: "the lens with a soft cloth.", start: 44 },
    ];
    const video = { title: "", url: "", lines, text: lines.map((l) => l.text).join(" ") };
    expect(findQuote("First you wipe the lens", video)?.at).toBe(39);
    expect(findQuote("Hello and welcome", video)?.at).toBe(0);
    expect(findQuote("the lens with a soft cloth", video)?.at).toBe(42);
  });
});

it("reads a page made to stop the app in no time", () => {
  const start = Date.now();
  for (const piece of ["[", "![", "[a](", "[](", "(", " ", "]("]) plain(piece.repeat(100_000));
  expect(Date.now() - start).toBeLessThan(500);
  expect(plain("Read  [our guide](https://x.y/z) ![photo](a.png) now")).toBe("Read our guide photo now");
});
