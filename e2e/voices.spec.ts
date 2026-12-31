import { expect, test, type Page } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

// The tests need two approved testimonials or more, with a link in the first one. The seed has them.

const section = (page: Page) => page.locator("#testimonials");
const voices = (page: Page) => page.locator("#testimonials .voices");
const talk = (page: Page) => page.locator("#testimonials .talk");
const shownName = (page: Page) => page.locator("#testimonials .say[data-on] strong");
const names = (page: Page) => page.locator("#testimonials .say strong").allTextContents();

/** Safari steps through buttons and links with Option held down. */
const tabKey = (browserName: string) => (browserName === "webkit" ? "Alt+Tab" : "Tab");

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
  browserName,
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
  await page.keyboard.press(tabKey(browserName));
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

test("the timer stops behind the open menu and behind a dialog", async ({ page }) => {
  await open(page);
  await look(page);
  await expect.poll(() => stateOfTimer(page)).toBe("running");

  await page.getByRole("button", { name: /open menu/i }).click();
  await expect.poll(() => stateOfTimer(page)).toBe("paused");
  await expect(voices(page)).toHaveAttribute("data-near");
  await page.keyboard.press("Escape");
  await expect.poll(() => stateOfTimer(page)).toBe("running");

  // Pressed from the script: a click would scroll to the button, and the voices would leave.
  await section(page)
    .getByRole("link", { name: "Share your experience" })
    .evaluate((link: HTMLElement) => link.click());
  await expect(page.getByRole("dialog", { name: "Share your experience" })).toBeVisible();
  await expect.poll(() => stateOfTimer(page)).toBe("paused");
  await expect(voices(page)).toHaveAttribute("data-near");
  await page.keyboard.press("Escape");
  await expect.poll(() => stateOfTimer(page)).toBe("running");
});

test("the words follow the portrait at once, also in a short voice on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const gaps = await page.locator("#testimonials .say").evaluateAll((says) =>
    says.map((say) => {
      const { bottom } = say.querySelector(".who-drop")!.getBoundingClientRect();
      return Math.round(say.querySelector("blockquote")!.getBoundingClientRect().top - bottom);
    }),
  );
  expect(gaps).toEqual(gaps.map(() => 26));
});

test("a voice that is not shown is inert", async ({ page, browserName }) => {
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
    await page.keyboard.press(tabKey(browserName));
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
      const share = section(page).getByRole("link", { name: "Share your experience" });
      // Without a script nothing can be sent, so the button does not show.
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

/** Holds the scripts back, as on a slow connection. The call that it returns lets them through. */
async function slow(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

/** React runs the section (as in bar.spec.ts), and the observers have had one round since then. */
async function hydrated(page: Page) {
  await page.waitForFunction(() =>
    Object.keys(document.querySelector("#testimonials .voices")!).some((key) =>
      key.startsWith("__reactProps"),
    ),
  );
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        new IntersectionObserver((_, eye) => {
          eye.disconnect();
          done();
        }).observe(document.querySelector("#testimonials .talk")!),
      ),
  );
}

/** The visitor stands at the section before its script is there, so no voice folds. */
async function arriveEarly(page: Page, early = async () => {}) {
  const release = await slow(page);
  await page.goto("/", { waitUntil: "commit" });
  await page
    .locator("#testimonials h2")
    .evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await early();
  release();
  await hydrated(page);
  await expect(section(page).getByRole("heading")).toBeInViewport();
}

test("the End key reaches the end while the voices fold on the way", async ({ page }) => {
  await arriveEarly(page);
  await expect(voices(page)).not.toHaveAttribute("data-folded");
  const left = () =>
    page.evaluate(() => document.documentElement.scrollHeight - innerHeight - Math.round(scrollY));
  await page.keyboard.press("End");
  await expect(voices(page)).toHaveAttribute("data-folded");
  await expect.poll(left).toBeLessThanOrEqual(2);
});

test("voices that are on the screen at the start stay until they are off it", async ({ page }) => {
  await arriveEarly(page);
  await expect(voices(page)).not.toHaveAttribute("data-folded");
  await expect(voices(page)).not.toHaveAttribute("data-say");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(voices(page)).toHaveAttribute("data-folded");
});

for (const size of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`the page stands while a rim of the card shows at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await arriveEarly(page);
    const next = () => page.locator("#contact h2").evaluate((el) => el.getBoundingClientRect().top);
    /** Scrolls until the lower edge of the card stands there, and says where the next heading is. */
    const rest = (bottom: number) =>
      voices(page).evaluate((el, bottom) => {
        scrollBy({ top: el.getBoundingClientRect().bottom - bottom, behavior: "instant" });
        return document.querySelector("#contact h2")!.getBoundingClientRect().top;
      }, bottom);
    const atRim = await rest(10);
    // Longer than the time after which a scroll counts as at rest.
    await page.waitForTimeout(500);
    expect(Math.abs((await next()) - atRim)).toBeLessThan(2);
    await expect(voices(page)).not.toHaveAttribute("data-folded");
    // Off the screen they fold, and the visitor keeps their place.
    const past = await rest(-10);
    await expect(voices(page)).toHaveAttribute("data-folded");
    await expect.poll(async () => Math.abs((await next()) - past)).toBeLessThan(2);
  });
}

for (const size of [
  { width: 320, height: 568 },
  { width: 1440, height: 700 },
]) {
  test(`late scripts move no words on the screen at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    const words = page.locator("#testimonials .say blockquote").first();
    const top = async () => (await words.boundingBox())!.y;
    let before = 0;
    await arriveEarly(page, async () => {
      // A long testimonial in the second voice. A style, so that the markup still hydrates.
      await page.addStyleTag({
        content: "#testimonials .say:nth-child(2) blockquote { min-height: 900px }",
      });
      // Low on the screen, so that the second voice starts below it.
      await words.evaluate((el) =>
        scrollBy({ top: el.getBoundingClientRect().top - innerHeight + 200, behavior: "instant" }),
      );
      await expect(words).toBeInViewport();
      before = await top();
    });
    await page.waitForTimeout(500);
    expect(Math.abs((await top()) - before)).toBeLessThan(2);
  });
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  for (const way of ["a reload", "a step back"] as const) {
    test(`${way} at ${size.width} px keeps the place and the voice`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page);
      await look(page);
      const second = (await names(page))[1];
      // By its name: the voices also change by themselves, so "Next" can lead further.
      await section(page).getByRole("button", { name: second, exact: true }).click();
      await expect(shownName(page)).toHaveText(second);
      // Below the section: the height above the visitor is what the script changes.
      await section(page).evaluate((el) =>
        window.scrollTo({ top: el.getBoundingClientRect().bottom + scrollY, behavior: "instant" }),
      );
      const where = () => section(page).evaluate((el) => el.getBoundingClientRect().bottom);
      const before = await where();

      // Not the load event: the dev server can hold it back, or reload the page again before it.
      if (way === "a reload") await page.reload({ waitUntil: "commit" });
      else {
        // Another port of this machine stands for another site: from there the page loads anew.
        const site = createServer((_, answer) => answer.end("<title>another site</title>"));
        await new Promise<void>((ready) => site.listen(0, "127.0.0.1", ready));
        await page.goto(`http://127.0.0.1:${(site.address() as AddressInfo).port}/`);
        await page.goBack({ waitUntil: "commit" });
        site.close();
      }
      await expect(voices(page)).toHaveAttribute("data-folded");
      await expect(shownName(page)).toHaveText(second);
      await expect.poll(async () => Math.abs((await where()) - before)).toBeLessThan(2);
    });
  }
}

test("a visitor who scrolls before the script arrives is not pulled back", async ({
  page,
  browserName,
}) => {
  await open(page);
  await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
  const release = await slow(page);
  await page.reload({ waitUntil: "commit" });
  const at = () => page.evaluate(() => Math.round(scrollY));
  // Until the browser has put the visitor back, a turn of the wheel would be lost. WebKit does that
  // only when everything has loaded, so there the visitor starts at the top.
  await page.locator("#testimonials h2").waitFor({ state: "attached" });
  if (browserName !== "webkit") await expect.poll(at).toBeGreaterThan(200);
  await page.waitForTimeout(500);
  const from = await at();
  await page.mouse.wheel(0, 700);
  await expect.poll(at).toBe(from + 700);
  release();
  await expect(voices(page)).toHaveAttribute("data-folded");
  // Longer than the two frames after which the script sets a place a second time.
  await page.waitForTimeout(500);
  expect(await at()).toBe(from + 700);
});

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

for (const how of ["Back to the site", "a link to the section"])
  test(`${how} shows one voice, with its head under the bar`, async ({ page }) => {
    if (how === "Back to the site") {
      await page.goto("/testimonials/new");
      await page.getByRole("link", { name: how }).click();
      await page.waitForURL("**/#testimonials");
    } else await page.goto("/#testimonials");
    await expect(voices(page)).toHaveAttribute("data-folded");
    await expect(page.locator("#testimonials .say:not([inert])")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Next testimonial" })).toBeInViewport();
    const bar = await page.locator("nav.bar").evaluate((el) => el.getBoundingClientRect().bottom);
    const head = section(page).getByRole("heading", { level: 2 });
    const top = await head.evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(bar);
    expect(top).toBeLessThan(bar + 200);
  });
