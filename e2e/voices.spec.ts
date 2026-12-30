import { expect, test, type Page } from "@playwright/test";

// The tests need two approved testimonials or more, with a link in the first one. The seed has them.

const section = (page: Page) => page.locator("#testimonials");
const voices = (page: Page) => page.locator("#testimonials .voices");
const talk = (page: Page) => page.locator("#testimonials .talk");
const shownName = (page: Page) => page.locator("#testimonials .say[data-on] strong");
const names = (page: Page) => page.locator("#testimonials .say strong").allTextContents();

/** The home page at its top, after the script has folded the voices below. */
async function open(page: Page) {
  await page.goto("/");
  await expect(voices(page)).toHaveAttribute("data-folded");
}

/** Puts the head of the section under the bar, with the mouse out of the way. */
async function look(page: Page) {
  await page.mouse.move(2, 2);
  await section(page).evaluate((el) =>
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" }),
  );
  await expect(voices(page)).toHaveAttribute("data-near");
}

/** The animation that fills the chosen name. It is the timer of the voice. */
const timer = (page: Page) =>
  page.evaluate(() => {
    const [run] = document.querySelector("#testimonials .pill .time")?.getAnimations() ?? [];
    return run ? { state: run.playState, ms: run.effect!.getComputedTiming().duration } : null;
  });
const stateOfTimer = async (page: Page) => (await timer(page))?.state ?? "none";
const endTimer = (page: Page) =>
  page.evaluate(() =>
    document.querySelector("#testimonials .pill .time")!.getAnimations()[0].finish(),
  );

test("voices change by themselves, pause under the mouse and with the focus, and stop after a choice", async ({
  page,
}) => {
  await open(page);
  await look(page);
  const all = await names(page);
  expect(all.length).toBeGreaterThan(1);
  await expect(shownName(page)).toHaveText(all[0]);

  const words = (await page.locator("#testimonials .say[data-on] blockquote").textContent())!
    .trim()
    .split(/\s+/).length;
  await expect.poll(() => stateOfTimer(page)).toBe("running");
  expect((await timer(page))!.ms).toBeCloseTo((2 + 0.26 * words) * 1000, 0);
  await endTimer(page);
  await expect(shownName(page)).toHaveText(all[1]);
  await expect.poll(() => stateOfTimer(page)).toBe("running");

  await page.locator("#testimonials .say[data-on] blockquote").hover();
  await expect.poll(() => stateOfTimer(page)).toBe("paused");
  await page.mouse.move(2, 2);
  await expect.poll(() => stateOfTimer(page)).toBe("running");

  await page.locator("#testimonials h2").click();
  await page.mouse.move(2, 2);
  await page.keyboard.press("Tab");
  await expect.poll(() => stateOfTimer(page)).toBe("paused");
  await expect(talk(page)).toHaveAttribute("aria-live", "off");

  await page.getByRole("button", { name: "Next testimonial" }).click();
  await page.mouse.move(2, 2);
  await expect(shownName(page)).toHaveText(all[2 % all.length]);
  await expect(talk(page)).toHaveAttribute("aria-live", "polite");
  await page.locator("#testimonials h2").click();
  await expect.poll(() => stateOfTimer(page)).toBe("none");

  // Back to the first by its name: it stays chosen and the pill lies on it.
  await page.getByRole("button", { name: all[0], exact: true }).click();
  await expect(shownName(page)).toHaveText(all[0]);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const pill = document.querySelector<HTMLElement>("#testimonials .pill")!;
        const [chosen] = pill.parentElement!.querySelectorAll<HTMLElement>(":scope > .opt");
        const inset = pill.style.clipPath.match(/inset\(([\d.]+)px [\d.]+px [\d.]+px ([\d.]+)px/);
        return (
          !!inset && Math.abs(+inset[1] - chosen.offsetTop) < 1 && +inset[2] === chosen.offsetLeft
        );
      }),
    )
    .toBe(true);
});

test("the timer stops while the section is off the screen", async ({ page }) => {
  await open(page);
  await look(page);
  await expect.poll(() => stateOfTimer(page)).toBe("running");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(() => stateOfTimer(page)).toBe("paused");
});

test("a voice that is not shown is inert", async ({ page }) => {
  await open(page);
  await look(page);
  const all = await names(page);
  await expect(page.locator("#testimonials .say[inert]")).toHaveCount(all.length - 1);
  await expect(page.locator("#testimonials .say[data-on][inert]")).toHaveCount(0);
  // Nothing that takes the focus may be hidden from assistive technology alone.
  expect(
    await section(page).evaluate(
      (el) =>
        [...el.querySelectorAll("[aria-hidden=true] :is(a, button)")].filter(
          (node) => !node.closest("[inert]"),
        ).length,
    ),
  ).toBe(0);

  const links = await page.locator("#testimonials .say[data-on] a").count();
  await page.locator("#testimonials h2").click();
  const reached: string[] = [];
  for (let i = 0; i < links + all.length; i++) {
    await page.keyboard.press("Tab");
    reached.push(
      await page.evaluate(
        () =>
          document.activeElement!.getAttribute("aria-label") ??
          document.activeElement!.textContent!,
      ),
    );
  }
  // The links of the shown voice, then the names. No link of another voice comes between.
  expect(reached.slice(0, links).every((name) => name.endsWith(all[0]))).toBe(true);
  expect(reached.slice(links)).toEqual(all);
});

for (const [why, use] of [
  ["without JavaScript", { javaScriptEnabled: false }],
  ["with reduced motion", { contextOptions: { reducedMotion: "reduce" as const } }],
] as const) {
  test.describe(why, () => {
    test.use(use);
    test("all voices stand below each other", async ({ page }) => {
      await page.goto("/");
      const quotes = page.locator("#testimonials blockquote");
      await expect.poll(() => quotes.count()).toBeGreaterThan(1);
      let below = 0;
      for (const quote of await quotes.all()) {
        await quote.scrollIntoViewIfNeeded();
        await expect(quote).toBeVisible();
        const box = (await quote.boundingBox())!;
        const top = box.y + (await page.evaluate(() => scrollY));
        expect(top).toBeGreaterThan(below);
        below = top + box.height;
        await expect(quote.locator(".w").first()).toHaveCSS("opacity", "1");
      }
      await expect(page.locator("#testimonials .who-row")).toHaveCount(0);
      const share = section(page).getByRole("button", { name: "Share your experience" });
      // Without a script the button can do nothing, so it does not show.
      if (why === "without JavaScript") await expect(share).toBeHidden();
      else await expect(share).toBeVisible();
    });
  });
}

test("the arrows stay inside the card at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await voices(page).scrollIntoViewIfNeeded();
  await expect(voices(page)).not.toHaveClass(/wait/);
  const card = (await voices(page).boundingBox())!;
  for (const chip of await page.locator("#testimonials .who > .opt").all()) {
    const { x, width } = (await chip.boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(card.x + card.width);
  }
  for (const name of ["Testimonial before", "Next testimonial"]) {
    const arrow = (await page.getByRole("button", { name }).boundingBox())!;
    expect(arrow.x).toBeGreaterThanOrEqual(card.x);
    expect(arrow.x + arrow.width).toBeLessThanOrEqual(card.x + card.width);
    expect(arrow.y + arrow.height).toBeLessThanOrEqual(card.y + card.height);
    expect(arrow.width).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("voices that are on the screen at the start stay until they are off it", async ({ page }) => {
  // The scripts wait until the visitor stands at the section.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/**/*.js*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await page
    .locator("#testimonials h2")
    .evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  release();
  // The observer has spoken when the button of the bar works.
  await page.getByRole("button", { name: /open menu/i }).click();
  await page.keyboard.press("Escape");
  await expect(section(page).getByRole("heading")).toBeInViewport();
  await expect(voices(page)).not.toHaveAttribute("data-folded");
  await expect(voices(page)).not.toHaveAttribute("data-say");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(voices(page)).toHaveAttribute("data-folded");
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  for (const way of ["a reload", "a step back"] as const) {
    test(`${way} at ${size.width} px keeps the place and the voice`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page);
      await look(page);
      await page.getByRole("button", { name: "Next testimonial" }).click();
      const second = (await names(page))[1];
      await expect(shownName(page)).toHaveText(second);
      // Below the section: the height above the visitor is what the script changes.
      await section(page).evaluate((el) =>
        window.scrollTo({ top: el.getBoundingClientRect().bottom + scrollY, behavior: "instant" }),
      );
      const where = () => section(page).evaluate((el) => el.getBoundingClientRect().bottom);
      const before = await where();

      if (way === "a reload") await page.reload();
      else {
        await page.goto("/testimonials/new");
        await page.goBack();
      }
      await expect(voices(page)).toHaveAttribute("data-folded");
      await expect(shownName(page)).toHaveText(second);
      await expect.poll(async () => Math.abs((await where()) - before)).toBeLessThan(2);
    });
  }
}

test("motion off and on below the section keeps the visitor's place", async ({ page }) => {
  await open(page);
  await page.locator("footer").scrollIntoViewIfNeeded();
  const bottom = () => section(page).evaluate((el) => el.getBoundingClientRect().bottom);
  await expect.poll(bottom).toBeLessThan(0);
  // Scrolling is smooth here, so wait until it rests.
  let before = 0;
  await expect.poll(async () => before === (before = await bottom())).toBe(true);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(voices(page)).not.toHaveAttribute("data-folded");
  await expect.poll(async () => Math.abs((await bottom()) - before)).toBeLessThan(2);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(voices(page)).toHaveAttribute("data-folded");
  await expect.poll(async () => Math.abs((await bottom()) - before)).toBeLessThan(2);
});

test("every voice prints", async ({ page }) => {
  await open(page);
  await page.emulateMedia({ media: "print" });
  let below = 0;
  for (const quote of await page.locator("#testimonials blockquote").all()) {
    await expect(quote).toBeVisible();
    const box = (await quote.boundingBox())!;
    expect(box.y).toBeGreaterThan(below);
    below = box.y + box.height;
    await expect(quote.locator(".w").first()).toHaveCSS("opacity", "1");
  }
  await expect(page.locator("#testimonials .who-row")).toBeHidden();
});
