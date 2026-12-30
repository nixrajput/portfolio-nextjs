import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PALETTES } from "../src/lib/palettes";

const DPI = 144;
/** The lightest grey that still has 4.5:1 on white. */
const INK = 118;

/** A page of "pdftoppm -gray": "P5", width, height and 255, then one byte a pixel. */
function pixels(file: string) {
  const data = readFileSync(file);
  const [, width, height] = data.toString("latin1", 0, 32).split(/\s+/).map(Number);
  return (x: number, y: number) => data[data.length - width * height + y * width + x];
}

/** Words of the PDF with a part that has no dark pixel: painted over, pale or not drawn. */
function unreadable(pdf: string) {
  const text = execFileSync("pdftotext", ["-bbox", pdf, "-"], { encoding: "utf-8" });
  execFileSync("pdftoppm", ["-gray", "-r", `${DPI}`, pdf, pdf]);
  const pages = text.split("<page ").slice(1);
  const digits = String(pages.length).length;
  const found: string[] = [];
  let words = 0;
  pages.forEach((page, p) => {
    const at = pixels(`${pdf}-${String(p + 1).padStart(digits, "0")}.pgm`);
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
          for (let y = Math.floor(y0); y < y1; y++) darkest = Math.min(darkest, at(x, y));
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

const looks = [
  { theme: "light", palette: "iris" },
  ...PALETTES.map((p) => ({ theme: "dark", palette: p.id })),
];

/** White on a fill is not the text colour of a theme. */
const ON_FILL = ".primary, .face .open, [class*='text-white']";

async function open(page: Page, path: string, theme: string, palette: string) {
  await page.addInitScript(
    ([t, p]) => {
      localStorage.setItem("theme", t);
      localStorage.setItem("palette", p);
    },
    [theme, palette],
  );
  await page.goto(path);
  // Printed while the effects still wait below the screen.
  if (path === "/") await expect(page.locator("#about .fx-letters.wait")).toBeAttached();
  else await expect(page.getByRole("button", { name: /submit testimonial/i })).toBeEnabled();
}

for (const { theme, palette } of looks) {
  for (const path of ["/", "/testimonials/new"]) {
    test(`${path} has dark text on paper in ${theme} ${palette}`, async ({ page }) => {
      await open(page, path, theme, palette);
      await page.emulateMedia({ media: "print" });

      const pale = () =>
        page.locator("body *:not(script, style)").evaluateAll((nodes, onFill) => {
          const paper = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
          return nodes.flatMap((node) => {
            const text = [...node.childNodes]
              .map((c) => (c.nodeType === 3 ? c.textContent!.trim() : ""))
              .join("");
            if (!text || node.closest(`.vh, .sr-only, ${onFill}`)) return [];
            if (!node.getClientRects().length) return [];
            const style = getComputedStyle(node);
            paper.fillStyle = "#fff";
            paper.fillRect(0, 0, 1, 1);
            // An outlined name has its colour in the outline.
            paper.fillStyle = parseFloat(style.webkitTextStrokeWidth)
              ? style.webkitTextStrokeColor
              : style.color;
            paper.fillRect(0, 0, 1, 1);
            const [r, g, b] = [...paper.getImageData(0, 0, 1, 1).data].map((v) => {
              const c = v / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            const contrast = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
            return contrast < 4.5 ? [`${text.slice(0, 30)} (${contrast.toFixed(1)})`] : [];
          });
        }, ON_FILL);
      await expect.poll(pale).toEqual([]);
    });
  }
}

// Only the PDF shows what paper shows: print emulation paints in another way.
test.describe("on the PDF", () => {
  test.skip(!!spawnSync("pdftoppm", ["-v"]).error, "needs pdftoppm and pdftotext (poppler)");

  for (const { theme, palette } of looks) {
    for (const path of ["/", "/testimonials/new"]) {
      test(`${path} prints readable in ${theme} ${palette}`, async ({ page }, info) => {
        await open(page, path, theme, palette);
        // Of the home page: the three sections that are drawn for paper so far.
        const others =
          path === "/" ? "main section:not(#about, #skills, #experience), footer" : "footer";
        await page.addStyleTag({
          content: `@media print { ${ON_FILL} { visibility: hidden } ${others} { display: none } }`,
        });

        const pdf = info.outputPath("page.pdf");
        // A4 is narrow enough for the one-column layout, where the portrait stands on top.
        await page.pdf({ path: pdf, format: "A4" });
        expect(unreadable(pdf)).toEqual([]);
      });
    }
  }
});
