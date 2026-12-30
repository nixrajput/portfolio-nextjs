import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// The end of the page on paper. Only the PDF shows what paper shows: print emulation paints in
// another way. It needs these sections switched on, as in the seed.
const DPI = 144;
/** The lightest grey that still has 4.5:1 on white. */
const INK = 118;

/** The pages of a PDF in grey: a "P5" header, then one byte a pixel. */
function pages(pdf: string) {
  execFileSync("pdftoppm", ["-gray", "-r", `${DPI}`, pdf, pdf]);
  const count = Number(
    /Pages:\s+(\d+)/.exec(execFileSync("pdfinfo", [pdf], { encoding: "utf-8" }))![1],
  );
  return Array.from({ length: count }, (_, p) => {
    const data = readFileSync(`${pdf}-${String(p + 1).padStart(String(count).length, "0")}.pgm`);
    const [, width, height] = data.toString("latin1", 0, 32).split(/\s+/).map(Number);
    const body = data.subarray(data.length - width * height);
    return { at: (x: number, y: number) => body[y * width + x], body };
  });
}

/** Words of the PDF with a part that has no dark pixel: painted over, pale or not drawn. */
function unreadable(pdf: string) {
  const text = execFileSync("pdftotext", ["-bbox", pdf, "-"], { encoding: "utf-8" });
  const sheets = pages(pdf);
  const found: string[] = [];
  let words = 0;
  text
    .split("<page ")
    .slice(1)
    .forEach((page, p) => {
      const box = /<word xMin="(.+?)" yMin="(.+?)" xMax="(.+?)" yMax="(.+?)">(.*?)<\/word>/g;
      for (const [, left, top, right, bottom, word] of page.matchAll(box)) {
        words++;
        const [x0, y0, x1, y1] = [left, top, right, bottom].map((v) => (Number(v) * DPI) / 72);
        // Parts of up to three letters, so that a word that is half covered does not pass.
        const parts = Math.ceil(word.length / 3);
        for (let i = 0; i < parts; i++) {
          let darkest = 255;
          const end = x0 + ((x1 - x0) * (i + 1)) / parts;
          for (let x = Math.floor(x0 + ((x1 - x0) * i) / parts); x < end; x++) {
            for (let y = Math.floor(y0); y < y1; y++)
              darkest = Math.min(darkest, sheets[p].at(x, y));
          }
          if (darkest > INK) {
            found.push(`page ${p + 1}: ${word} (${darkest})`);
            break;
          }
        }
      }
    });
  expect(words, "the PDF has text").toBeGreaterThan(20);
  return found;
}

async function open(page: Page) {
  await page.goto("/");
  await expect(page.locator("#services .svc[data-ready]").first()).toBeAttached();
  // The other sections have their own print test. The bar is fixed, so it lies on every page.
  await page.addStyleTag({
    content: `@media print {
      main section:not(#services, #support, #faq, #contact) { display: none }
      nav { opacity: 0 !important }
    }`,
  });
}

test.describe("on the PDF", () => {
  test.skip(!!spawnSync("pdftoppm", ["-v"]).error, "needs pdftoppm and pdftotext (poppler)");

  for (const printBackground of [false, true]) {
    const paper = printBackground ? "with" : "without";

    test(`the end of the page prints in full ${paper} background graphics`, async ({
      page,
    }, info) => {
      await open(page);
      const hidden = await page.locator("#services .tale, #faq details p").allTextContents();
      expect(hidden.length).toBeGreaterThan(1);

      const pdf = info.outputPath("page.pdf");
      await page.pdf({ path: pdf, format: "A4", printBackground });
      expect(unreadable(pdf)).toEqual([]);

      // What is folded or closed on the screen is on the paper too.
      const bare = (s: string) => s.replace(/\s/g, "");
      const printed = bare(execFileSync("pdftotext", ["-raw", pdf, "-"], { encoding: "utf-8" }));
      for (const text of hidden) expect(printed).toContain(bare(text).slice(0, 30));
    });

    // Icons are no words, so each group is printed alone and must leave ink.
    for (const icons of [
      "#contact .social svg",
      ".site-foot .social svg",
      ".site-foot .logo svg",
    ]) {
      test(`${icons} prints ${paper} background graphics`, async ({ page }, info) => {
        await open(page);
        await page.addStyleTag({
          content: `@media print {
            body * { visibility: hidden !important }
            ${icons}, ${icons} * { visibility: visible !important }
          }`,
        });

        const pdf = info.outputPath("icons.pdf");
        await page.pdf({ path: pdf, format: "A4", printBackground });
        expect(pages(pdf).some((sheet) => sheet.body.some((grey) => grey <= INK))).toBe(true);
      });
    }
  }
});
