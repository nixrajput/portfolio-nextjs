import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf-8");

test("homepage loads with correct title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Nikhil Rajput/);
});

test("hero section h1 is visible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("key section anchors exist in the DOM", async ({ page }) => {
  await page.goto("/");
  // The page uses id-based anchors for the single-page sections
  await expect(page.locator("#hero")).toBeAttached();
  await expect(page.locator("#projects")).toBeAttached();
  await expect(page.locator("#contact")).toBeAttached();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds nothing in ${colorScheme}`, async ({ page }) => {
    // Without motion everything stands still, so axe reads the colours that the visitor reads.
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#services .svc[data-ready]").first()).toBeAttached();
    await page.evaluate(AXE);
    const found = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
      const { violations } = await axe.run(document);
      return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    });
    expect(found).toEqual([]);
  });
}

test("no sideways scroll at any width from 320 to 3440 px", async ({ page }) => {
  await page.goto("/");
  for (const width of [320, 390, 768, 1440, 1920, 2560, 3440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            scrollTo({ left: 9999, top: scrollY, behavior: "instant" });
            const root = document.documentElement;
            return [scrollX, root.scrollWidth - root.clientWidth];
          }),
        { message: `at ${width}` },
      )
      .toEqual([0, 0]);
  }
});

test("the section numbers count up from 02 without a gap", async ({ page }) => {
  await page.goto("/");
  const numbers = await page.locator("main section .label b").allTextContents();
  expect(numbers.length).toBeGreaterThan(0);
  expect(numbers).toEqual(numbers.map((_, i) => String(i + 2).padStart(2, "0")));
});

/** Where the page stands in the run of section 2: 0 is the pinned start, 1 its end. */
const run = (page: Page) =>
  page.evaluate(() => {
    const drop = document.querySelector<HTMLElement>("#drop")!;
    const length = drop.offsetHeight - drop.querySelector<HTMLElement>(".pin")!.offsetHeight;
    return -drop.getBoundingClientRect().top / length;
  });

async function toMiddle(page: Page) {
  await page.goto("/");
  // The script of the section has run.
  await expect(page.locator("#drop .sea")).toHaveAttribute("style", /visibility/);
  await page.evaluate(() => {
    const drop = document.querySelector<HTMLElement>("#drop")!;
    const length = drop.offsetHeight - drop.querySelector<HTMLElement>(".pin")!.offsetHeight;
    const top = drop.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.round(top + length * 0.5), behavior: "instant" });
  });
  await expect(page.locator("#drop .sea")).toHaveCSS("visibility", "visible");
}

test("reload, back button and resize in the middle of section 2", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await toMiddle(page);
  const y = await page.evaluate(() => scrollY);
  const here = async () => {
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
    await expect(page.locator("#drop .sea")).toHaveCSS("visibility", "visible");
  };

  await page.reload();
  await here();

  await page.goto("/testimonials/new");
  await page.goBack();
  // Waits through the reload of the document, which an evaluate would not.
  await page.waitForFunction((y) => scrollY === y, y);
  await here();

  // A phone that is turned: the section gets another height, and the visitor stays at the same part.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => run(page)).toBeGreaterThan(0.4);
  await expect.poll(() => run(page)).toBeLessThan(0.6);
  await expect(page.locator("#drop .sea")).toHaveCSS("visibility", "visible");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => run(page)).toBeGreaterThan(0.4);
  await expect.poll(() => run(page)).toBeLessThan(0.6);
});

test("Animations off in the middle of section 2 keeps the place and hides nothing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await toMiddle(page);

  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("switch", { name: /animations/i }).click();
  await expect(page.locator("html")).not.toHaveClass(/(^| )live( |$)/);
  await expect
    .poll(() => page.locator("#drop").evaluate((el) => Math.round(el.getBoundingClientRect().top)))
    .toBe(0);
  await expect(page.locator("#drop .says").first()).toBeInViewport();
  // Nothing of the page waits to come in.
  const hidden = () =>
    page.locator("main section :is(h2, h3, p, li)").evaluateAll((nodes) =>
      nodes
        // What a visitor folds or opens: the rows, the FAQ answers, the long text of a service.
        .filter((node) => !node.closest("[hidden], details, .tale, [inert]"))
        .filter(
          (node) => !node.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        )
        .map((node) => node.textContent!.trim().slice(0, 40)),
    );
  await expect.poll(hidden).toEqual([]);
});

/** The scroll position once it stands still: html scrolls smoothly, also to a hash. */
async function rest(page: Page) {
  let last = -1;
  await expect
    .poll(
      async () => {
        const y = await page.evaluate(() => scrollY);
        const still = y === last;
        last = y;
        return still;
      },
      { intervals: [400] },
    )
    .toBe(true);
  return last;
}

// html scrolls smoothly, and WebKit stops half way when the script of the hash asks for that again.
for (const id of ["about", "projects", "services", "contact"]) {
  test(`a link to #${id} arrives there`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/#${id}`);
    // Longer than the script of the hash polls.
    await page.waitForTimeout(3200);
    await rest(page);
    // How far the section is from its place. The end of the page is as far as it gets.
    const off = await page.locator(`#${id}`).evaluate((el) => {
      const by = el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop);
      const left = document.documentElement.scrollHeight - innerHeight - scrollY;
      return left < 2 && by > 0 ? 0 : Math.round(by);
    });
    expect(Math.abs(off)).toBeLessThan(3);
  });
}

// Ruling 29: the browser returns the visitor, and the script does not jump to the section.
test("a reload with a hash keeps the place", async ({ page }) => {
  await page.goto("/#projects");
  await expect(page.locator("#projects .view").first()).toBeVisible();
  await rest(page);
  await page.mouse.move(100, 100);
  await page.mouse.wheel(0, 700);
  const y = await rest(page);

  await page.reload();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  // Longer than the script of the hash polls.
  await page.waitForTimeout(3200);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

test("a hash does not pull back a visitor who scrolls before the scripts arrive", async ({
  page,
}) => {
  let release = () => {};
  const scripts = new Promise<void>((done) => (release = done));
  await page.route(/\.js(\?|$)/, async (route) => {
    await scripts;
    await route.continue();
  });
  await page.goto("/#projects", { waitUntil: "commit" });
  await expect(page.locator("#contact")).toBeAttached();
  await rest(page);
  await page.mouse.move(100, 100);
  await page.mouse.wheel(0, 1200);
  const y = await rest(page);
  release();
  await page.waitForLoadState("load");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

// Every section that changes its height with motion, together: the drop, the lift of the section
// after it, the folded voices and the headings in letters.
for (const size of [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
]) {
  test(`"Animations" off and on at the end of the page moves nothing at ${size.width}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize(size);
    await page.goto("/");
    await expect(page.locator("#drop .sea")).toHaveAttribute("style", /visibility/);
    // Down step by step, so that every section has come in and folded.
    for (let i = 0; i < 40; i++) {
      await page.mouse.wheel(0, size.height);
      await page.waitForTimeout(60);
    }
    await rest(page);
    const top = () => page.locator("footer").evaluate((el) => el.getBoundingClientRect().top);
    const before = await top();
    const moved = async () => Math.abs((await top()) - before);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("html")).not.toHaveClass(/(^| )live( |$)/);
    await rest(page);
    await expect.poll(moved).toBeLessThan(2);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator("html")).toHaveClass(/(^| )live( |$)/);
    await rest(page);
    await expect.poll(moved).toBeLessThan(2);
  });
}
