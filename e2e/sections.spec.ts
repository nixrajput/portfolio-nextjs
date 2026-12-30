import { expect, test } from "@playwright/test";

test("the experience heading fills after a resize while its column sticks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/");
  // The column sticks only when the page clips sideways and does not scroll.
  await page.addStyleTag({ content: "html, body { overflow-x: clip !important }" });
  const fx = page.locator("#experience .fx-level");
  await expect(fx).toHaveClass(/wait/);
  const start = await page
    .locator("#experience")
    .evaluate((section) => section.getBoundingClientRect().top + window.scrollY);
  const scrollTo = (top: number) =>
    page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
  const headingTop = () => fx.evaluate((el) => el.getBoundingClientRect().top);

  await scrollTo(start + 300);
  expect(await headingTop(), "the column is stuck").toBeGreaterThan(50);
  await page.setViewportSize({ width: 1300, height: 800 });
  // Two frames: the size change has been measured.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  await scrollTo(start - 20);

  expect(await headingTop(), "the heading is in the upper half").toBeLessThan(400);
  await expect.poll(() => fx.evaluate((el) => el.style.getPropertyValue("--p"))).toBe("1.000");
});

test("a heading that is split in letters is selected once", async ({ page }) => {
  await page.goto("/");
  const heading = page.locator("#about h2");
  await expect(heading.locator("i").first()).toBeAttached();

  const selected = await heading.evaluate((h2) => {
    getSelection()!.selectAllChildren(h2);
    return getSelection()!.toString().trim();
  });
  expect(selected).toBe("A bit about me");
});

test("no skill name breaks inside a word at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  const names = page.locator("#skills .skill > span:last-child");
  await expect.poll(() => names.count()).toBeGreaterThan(0);

  const broken = await names.evaluateAll((spans) =>
    spans.flatMap((span) => {
      const text = span.firstChild!;
      return Array.from(text.textContent!.matchAll(/\S+/g))
        .filter((word) => {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          return range.getClientRects().length > 1;
        })
        .map((word) => word[0]);
    }),
  );
  expect(broken).toEqual([]);
  await expect(page.locator("#skills .dew").first()).toHaveCSS("width", "58px");
});
