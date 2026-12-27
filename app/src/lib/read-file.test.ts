import { zipSync, strToU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { expect, it, vi } from "vitest";

vi.mock("./supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { firstPages, withoutTags, wordText, hasWords } from "./read-file";

const pdfWith = async (pages: number) => {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage();
  return pdf.save();
};

it("sends and pays only the first five pages", async () => {
  const short = await firstPages(await pdfWith(25));
  expect(short.pages).toBe(5);
  expect((await PDFDocument.load(short.bytes)).getPageCount()).toBe(5);
  expect((await firstPages(await pdfWith(2))).pages).toBe(2);
});

it("turns a table into lines that read like text", () => {
  expect(
    withoutTags("<p>My sheet</p><table><tr><td>Paint &amp; paper</td><td>180</td></tr><tr><td>Price</td><td></td><td>780</td></tr></table>"),
  ).toBe("My sheet\nPaint & paper, 180\nPrice, 780");
});

it("reads a file that is made to be slow at once", () => {
  const start = Date.now();
  for (const piece of [" ", "<", "<td", "</td> ", "&a", "\n "]) withoutTags(`a${piece.repeat(200_000)}b`);
  expect(Date.now() - start).toBeLessThan(2_000);
});

it("reads the text of a Word file", () => {
  const xml = "<w:document><w:p><w:r><w:t>I counted 9 hours.</w:t></w:r></w:p><w:p><w:r><w:t>Price 1110</w:t></w:r></w:p></w:document>";
  expect(wordText(zipSync({ "word/document.xml": strToU8(xml) }))).toBe("I counted 9 hours.\nPrice 1110");
});

it("has the words in a photo read, unless the first look clearly says that there are none", () => {
  expect(hasWords("YES. The photo shows a sheet of paper.")).toBe(true);
  expect(hasWords("There is blue handwriting on the top portion of the paper.")).toBe(true);
  expect(hasWords("**NO** The photo shows a plain table.")).toBe(false);
  expect(hasWords("Nothing but a note with writing.")).toBe(true);
});
