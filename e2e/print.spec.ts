import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PALETTES } from "../src/lib/palettes";

// The site on paper. It needs the home sections switched on, as in the seed.
const DPI = 144;
/** The lightest grey that still has 4.5:1 on white. */
const INK = 118;

const looks = [
  { theme: "light", palette: "iris" },
  ...PALETTES.map((p) => ({ theme: "dark", palette: p.id })),
];

/** White on a fill is not the text colour of a theme. */
const ON_FILL = ".primary, .face .open, [class*='text-white']";
/**
 * Not measured against white paper: fills that print with their colour, and the white copy that a
 * pill clips to the chosen option.
 */
const OWN_GROUND = ".drop .sea, .who-drop, .pill";

async function open(page: Page, path: string, theme = "light", palette = "iris") {
  await page.addInitScript(
    ([t, p]) => {
      localStorage.setItem("theme", t);
      localStorage.setItem("palette", p);
    },
    [theme, palette],
  );
  await page.goto(path);
  // Printed while the effects still wait below the screen.
  if (path === "/") {
    await expect(page.locator("#about .fx-letters.wait")).toBeAttached();
    await expect(page.locator("#services .svc[data-ready]").first()).toBeAttached();
  } else await expect(page.getByRole("button", { name: /submit testimonial/i })).toBeEnabled();
}

/** Text that the paper shows and that is paler than 4.5:1 on white. Closed menus do not count. */
const pale = (page: Page) =>
  page.locator("body *:not(script, style)").evaluateAll((nodes, skip) => {
    const paper = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
    return nodes.flatMap((node) => {
      const text = [...node.childNodes]
        .map((c) => (c.nodeType === 3 ? c.textContent!.trim() : ""))
        .join("");
      if (!text || node.closest(`.vh, .sr-only, ${skip}`)) return [];
      if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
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
  }, `${ON_FILL}, ${OWN_GROUND}`);

for (const { theme, palette } of looks) {
  for (const path of ["/", "/testimonials/new"]) {
    test(`${path} has dark text on paper in ${theme} ${palette}`, async ({ page }) => {
      await open(page, path, theme, palette);
      await page.emulateMedia({ media: "print" });
      await expect.poll(() => pale(page)).toEqual([]);

      // The check itself still sees pale text.
      await page.evaluate(() => {
        const probe = Object.assign(document.createElement("p"), { textContent: "pale probe" });
        probe.style.color = "#999";
        document.querySelector("main")!.append(probe);
      });
      await expect.poll(() => pale(page)).toEqual(["pale probe (2.8)"]);
    });
  }
}

// Ruling 34: the small numbers of the project filter and the initials of the voices.
test("the filter counts and the initials are readable on paper", async ({ page }) => {
  await open(page, "/", "dark");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#projects .sift small").first()).toBeVisible();
  expect((await pale(page)).filter((t) => /^\d+ \(/.test(t))).toEqual([]);
  // White initials need their drop on the paper (the tokens test holds white on it at 4.5:1).
  await expect(page.locator("#testimonials .who-drop b").first()).toHaveCSS(
    "print-color-adjust",
    "exact",
  );
});

// The loop of the roles stands still on paper and wraps, so that no role is cut.
test("every role of the first screen is on the page in print", async ({ page }) => {
  await page.setViewportSize({ width: 794, height: 1000 });
  await open(page, "/");
  await page.emulateMedia({ media: "print" });
  const outside = () =>
    page.locator("#hero .roles .track span span").evaluateAll(
      (roles) =>
        roles
          .filter((role) => role.checkVisibility())
          .map((role) => role.getBoundingClientRect())
          .filter((box) => box.left < 0 || box.right > document.documentElement.clientWidth).length,
    );
  await expect.poll(outside).toBe(0);
});

// Only the PDF shows what paper shows: print emulation paints in another way.
test.describe("on the PDF", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "page.pdf is for Chromium only");
  test.skip(!!spawnSync("pdftoppm", ["-v"]).error, "needs pdftoppm and pdftotext (poppler)");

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

  /** The words of each page with their boxes, in points. */
  function words(pdf: string) {
    const text = execFileSync("pdftotext", ["-bbox", pdf, "-"], { encoding: "utf-8" });
    const box = /<word xMin="(.+?)" yMin="(.+?)" xMax="(.+?)" yMax="(.+?)">(.*?)<\/word>/g;
    return text
      .split("<page ")
      .slice(1)
      .map((page) =>
        [...page.matchAll(box)].map(([, left, top, right, bottom, word]) => ({
          word,
          left: Number(left),
          top: Number(top),
          right: Number(right),
          bottom: Number(bottom),
        })),
      );
  }

  /** Words of the PDF with a part that has no dark pixel: painted over, pale or not drawn. */
  function unreadable(pdf: string) {
    const sheets = pages(pdf);
    const found: string[] = [];
    let count = 0;
    words(pdf).forEach((page, p) => {
      for (const { word, left, top, right, bottom } of page) {
        // Ornaments, light on purpose: the marks between roles and tags, and the sleep of keepwake.
        if (word === "✦" || word === "/" || word === "z") continue;
        count++;
        const [x0, y0, x1, y1] = [left, top, right, bottom].map((v) => (v * DPI) / 72);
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
    expect(count, "the PDF has text").toBeGreaterThan(20);
    return found;
  }

  /** Text of a PDF without any space, to look for a sentence that wrapped. */
  const bare = (s: string) => s.replace(/\s/g, "");

  // The initials are white on a drop too: the grey check against paper says nothing about them.
  const print = (page: Page) =>
    page.addStyleTag({
      content: `@media print { ${ON_FILL}, .who-drop b { visibility: hidden } }`,
    });

  for (const { theme, palette } of looks) {
    for (const path of ["/", "/testimonials/new"]) {
      test(`${path} prints readable in ${theme} ${palette}`, async ({ page }, info) => {
        await open(page, path, theme, palette);
        await print(page);
        const pdf = info.outputPath("page.pdf");
        // A4 is narrow enough for the one-column layout, where the portrait stands on top.
        await page.pdf({ path: pdf, format: "A4" });
        expect(unreadable(pdf)).toEqual([]);
      });
    }
  }

  test("no heading stands alone at the foot of a page", async ({ page }, info) => {
    await open(page, "/");
    const headings = await page
      .locator("main section h2")
      .evaluateAll((all) => all.map((h) => h.querySelector(".vh")?.textContent ?? h.textContent!));
    const alone: string[] = [];
    for (const format of ["A4", "Letter"]) {
      const pdf = info.outputPath(`${format}.pdf`);
      await page.pdf({ path: pdf, format });
      // In the order of the eye. pdftotext ends each page with a form feed.
      const sheets = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf-8" }).split(
        "\f",
      );
      for (const [i, sheet] of sheets.entries()) {
        const last = headings.find((h) => bare(sheet).endsWith(bare(h)));
        if (last) alone.push(`${format} page ${i + 1}: ${last}`);
      }
    }
    expect(alone).toEqual([]);
  });

  // Text over text is still dark, so the ink check cannot see it.
  test("no word is printed over another", async ({ page }, info) => {
    await open(page, "/");
    const over: string[] = [];
    for (const format of ["A4", "Letter"]) {
      const pdf = info.outputPath(`${format}.pdf`);
      await page.pdf({ path: pdf, format });
      words(pdf).forEach((sheet, p) => {
        sheet.forEach((a, i) => {
          for (const b of sheet.slice(i + 1)) {
            const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            // The boxes of two tight lines of the big name share less than half of their height.
            if (x > 1 && y > Math.min(a.bottom - a.top, b.bottom - b.top) / 2)
              over.push(`${format} page ${p + 1}: ${a.word} over ${b.word}`);
          }
        });
      });
    }
    expect(over).toEqual([]);
  });

  for (const printBackground of [false, true]) {
    const paper = printBackground ? "with" : "without";

    test(`the home page prints in full ${paper} background graphics`, async ({ page }, info) => {
      await open(page, "/");
      await print(page);
      // What is folded or closed on the screen is on the paper too.
      const hidden = await page.locator("#services .tale, #faq details p").allTextContents();
      expect(hidden.length).toBeGreaterThan(1);
      // A heading in letters also holds a copy for screen readers, which is not drawn.
      const headings = await page
        .locator("main section h2")
        .evaluateAll((all) =>
          all.map((h) => h.querySelector(".vh")?.textContent ?? h.textContent!),
        );
      expect(headings.length).toBeGreaterThan(5);

      const pdf = info.outputPath("page.pdf");
      await page.pdf({ path: pdf, format: "A4", printBackground });
      expect(unreadable(pdf)).toEqual([]);

      const printed = bare(execFileSync("pdftotext", ["-raw", pdf, "-"], { encoding: "utf-8" }));
      for (const text of [...hidden, ...headings]) {
        expect(printed).toContain(bare(text).slice(0, 30));
      }
    });

    // Icons are no words, and neither is a drop: each group is printed alone and must leave ink.
    for (const icons of [
      "#contact .social svg",
      ".site-foot .social svg",
      ".site-foot .logo svg",
      "#testimonials .who-drop",
    ]) {
      test(`${icons} prints ${paper} background graphics`, async ({ page }, info) => {
        await open(page, "/");
        await page.addStyleTag({
          content: `@media print {
            body * { visibility: hidden !important }
            ${icons}, ${icons} * { visibility: visible !important }
            ${icons} b { visibility: hidden !important }
          }`,
        });

        const pdf = info.outputPath("icons.pdf");
        await page.pdf({ path: pdf, format: "A4", printBackground });
        expect(pages(pdf).some((sheet) => sheet.body.some((grey) => grey <= INK))).toBe(true);
      });
    }
  }
});
