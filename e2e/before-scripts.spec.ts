import { expect, test, type Page } from "@playwright/test";

/** Text blocks that a visitor cannot see because they, or an ancestor, are transparent. */
function invisibleText(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes
      .filter((node) => {
        for (let el: Element | null = node; el; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.opacity === "0" || style.visibility === "hidden") return true;
        }
        return false;
      })
      .map((node) => node.textContent?.trim().slice(0, 40)),
  );
}

/** Text that paper would not show: pale, clipped away or without ink of its own. */
function unprinted(page: Page) {
  const blocks = "main section :is(h2, .bio, .stats, .work-head p)";
  return page.locator(`${blocks}, ${blocks} *`).evaluateAll((nodes) =>
    nodes
      .filter((node) => {
        const drawsText = [...node.childNodes].some(
          (c) => c.nodeType === 3 && c.textContent?.trim(),
        );
        // .vh is the copy for screen readers, which is never drawn.
        if (!drawsText || node.closest(".vh")) return false;
        if (/(, |\/ )0\)$/.test(getComputedStyle(node).color)) return true;
        for (let el: Element | null = node; el; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (Number(style.opacity) < 1 || style.clipPath !== "none") return true;
        }
        return false;
      })
      .map((node) => node.textContent?.trim().slice(0, 40)),
  );
}

test.describe("with the scripts held back", () => {
  test.beforeEach(async ({ page }) => {
    await page.route(/\.js(\?|$)/, (route) => route.abort());
  });

  test("name, buttons and bar are visible", async ({ page }) => {
    await page.goto("/");

    // toBeInViewport honours overflow clipping, which is how the name used to be hidden.
    const lines = page.locator("#hero h1 > span > span");
    for (const line of await lines.all()) await expect(line).toBeInViewport({ ratio: 0.9 });

    await expect(page.getByRole("link", { name: /view work/i })).toBeInViewport();
    await expect(page.getByRole("button", { name: /open menu/i })).toBeInViewport();
    // The controls of the bar itself: the closed menus below it are meant to be invisible.
    const bar = "nav[aria-label=Primary] > .row > a, nav[aria-label=Primary] .tools > button";
    await expect(page.locator(`:is(${bar})`)).toHaveCount(3);
    await expect
      .poll(() => invisibleText(page, `:is(${bar}), #hero h1, #hero p, #hero a`))
      .toEqual([]);
  });

  test("the text of each section is visible", async ({ page }) => {
    await page.goto("/");

    const text = "main section :is(h2, h3, p, li)";
    await expect.poll(() => page.locator(text).count()).toBeGreaterThan(20);
    await expect.poll(() => invisibleText(page, text)).toEqual([]);
  });

  test("the testimonial page has a submit button that cannot submit yet", async ({ page }) => {
    await page.goto("/testimonials/new");

    // Disabled until React runs: a native submit would put the email address in the URL.
    await expect(page.getByRole("button", { name: /submit testimonial/i })).toBeDisabled();
  });
});

// Unlike the block above, not even React's inline script runs, which swaps streamed content in.
test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the homepage shows the name, the buttons and the sections", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("#hero h1 > span > span").first()).toBeInViewport({ ratio: 0.9 });
    await expect(page.getByRole("link", { name: /view work/i })).toBeVisible();
    // They need a script, so they do not show without one.
    await expect(page.locator("nav[aria-label=Primary] > .row > .tools > button")).toHaveCount(2);
    await expect(page.getByRole("button", { name: /open menu/i })).toBeHidden();
    await expect(page.locator("nav[aria-label=Primary] > .row > .tools")).toBeHidden();

    const headings = page.locator("main > section h2");
    await expect.poll(() => headings.count()).toBeGreaterThan(3);
    for (const heading of await headings.all()) await expect(heading).toBeVisible();
    await expect.poll(() => invisibleText(page, "main section :is(h2, h3, p, li)")).toEqual([]);
  });

  test("printing shows headings, bio and numbers", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => page.locator("main section h2").count()).toBeGreaterThan(3);

    await page.emulateMedia({ media: "print" });
    await expect.poll(() => unprinted(page)).toEqual([]);
  });

  test("the testimonial and login pages show their buttons", async ({ page }) => {
    await page.goto("/testimonials/new");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: /submit testimonial/i })).toBeVisible();

    await page.goto("/login");
    await expect(page.getByRole("button", { name: /login with github/i })).toBeVisible();
  });
});

test("content below the screen comes in on scroll", async ({ page }) => {
  await page.goto("/");
  // Not a named section: an admin can switch any of them off.
  const last = page.locator("main .rise").last();

  await expect(last).toHaveClass(/(^| )wait( |$)/);
  await expect(last).toHaveCSS("opacity", "0");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveCSS("opacity", "1");
});

test("printing shows the content that has not come in yet", async ({ page }) => {
  await page.goto("/");
  const hidden = page.locator("main .rise.wait");
  await expect.poll(() => hidden.count()).toBeGreaterThan(0);

  await page.emulateMedia({ media: "print" });
  await expect.poll(() => invisibleText(page, "main section :is(h2, h3, p, li)")).toEqual([]);
  // The elements themselves, too: the stats are not in the text selector above.
  await expect
    .poll(() =>
      page
        .locator("main .rise")
        .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== "1").length),
    )
    .toBe(0);
});

test("printing shows headings, bio and numbers that have not moved yet", async ({ page }) => {
  await page.goto("/");
  // Both wait below the screen: the letters unseen, the bio pale.
  await expect(page.locator("#about .fx-letters.wait")).toBeAttached();
  await expect(page.locator("#about .bio.scrub")).toBeAttached();

  await page.emulateMedia({ media: "print" });
  await expect.poll(() => unprinted(page)).toEqual([]);
});

test("the bar keeps its background after a reload in mid page", async ({ page }) => {
  await page.goto("/");
  const backdrop = page.locator("nav[aria-label=Primary] div[aria-hidden=true]").first();

  // Retried: a scroll before React runs reaches no listener.
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    // Past section 2: the bar has no background while the drop lies under it.
    await page.locator("#about").evaluate((el) => {
      el.scrollIntoView({ behavior: "instant" });
      window.scrollBy({ top: 300, behavior: "instant" });
    });
    await expect(backdrop).toHaveCSS("opacity", "1", { timeout: 500 });
  }).toPass();

  await page.reload();
  await expect(backdrop).toHaveCSS("opacity", "1");
});
