import { expect, test, type Page } from "@playwright/test";

// The way to the top. It needs the tagline, so that the page has section 2.
const up = (page: Page) => page.locator("a.up");
const link = (page: Page) => page.getByRole("link", { name: "Scroll to top" });

/** A click before React runs reaches no listener. */
async function open(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => {
    const button = document.querySelector("#menu-btn");
    return !!button && Object.keys(button).some((key) => key.startsWith("__reactProps"));
  });
}

/** Scrolls so that the bottom of the element stands at this share of the screen. */
const bottomAt = (page: Page, selector: string, share: number) =>
  page.evaluate(
    ([s, at]) => {
      const bottom = document.querySelector(s as string)!.getBoundingClientRect().bottom;
      scrollTo({ top: bottom + scrollY - innerHeight * (at as number), behavior: "instant" });
    },
    [selector, share] as const,
  );

test("it shows after section 2 and not before", async ({ page }) => {
  await open(page);
  await expect(up(page)).toBeHidden();
  await expect(link(page)).toHaveCount(0);

  await bottomAt(page, "#drop", 0.5);
  await expect(up(page)).toBeHidden();
  await bottomAt(page, "#drop", 0.2);
  await expect(link(page)).toBeVisible();
  await expect(up(page)).toHaveCSS("position", "fixed");

  await bottomAt(page, "#drop", 0.5);
  await expect(up(page)).toBeHidden();
  const focused = await up(page).evaluate((a: HTMLElement) => {
    a.focus();
    return document.activeElement === a;
  });
  expect(focused).toBe(false);
});

test("without section 2 it shows after the first screen", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.getElementById("drop")!.remove());
  await bottomAt(page, "#hero", 0.5);
  await expect(up(page)).toBeHidden();
  await bottomAt(page, "#hero", 0.2);
  await expect(up(page)).toBeVisible();
});

test("a click goes to the top and the focus goes to the first screen", async ({ page }) => {
  await open(page);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await link(page).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator("#hero")).toBeFocused();
  await expect(up(page)).toBeHidden();
});

test("it does not print", async ({ page }) => {
  await open(page);
  await bottomAt(page, "#drop", 0.2);
  await expect(up(page)).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(up(page)).toHaveCSS("display", "none");
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("it is not there", async ({ page }) => {
    await page.goto("/");
    await expect(up(page)).toHaveCount(1);
    await page.keyboard.press("End");
    await expect(up(page)).toBeHidden();
  });
});

test.describe("on touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("it shows only on the way up", async ({ page }) => {
    await open(page);
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    test.skip(!coarse, "this engine does not emulate a coarse pointer");
    const by = async (top: number) => {
      await page.evaluate((y) => scrollBy({ top: y, behavior: "instant" }), top);
      await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    };
    await bottomAt(page, "#drop", -0.5);
    await by(200);
    await expect(up(page)).toBeHidden();
    await by(-100);
    await expect(up(page)).toBeVisible();
    await by(100);
    await expect(up(page)).toBeHidden();
  });
});
