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

test("in a narrow window it stays while it has the visible focus", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await open(page);
  await bottomAt(page, "#drop", -1);
  await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  await page.evaluate(() => scrollBy({ top: -100, behavior: "instant" }));
  await expect(up(page)).toBeVisible();
  // A key first, so that the focus counts as one from the keyboard.
  await page.keyboard.press("Shift");
  await up(page).focus();
  const from = await page.evaluate(() => scrollY);
  await page.keyboard.press("PageDown");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(from + 100);
  // It would be gone after 0.2 s.
  await page.waitForTimeout(600);
  await expect(up(page)).toBeVisible();
  await expect(up(page)).toBeFocused();
  // Without the focus it goes away.
  await up(page).evaluate((el) => el.blur());
  await expect(up(page)).toBeHidden();
});

/** How high the liquid stands, from 0 to 1. The first corner of its polygon is its surface. */
const level = (page: Page) =>
  page.locator("a.up .liquid").evaluate((el) => {
    const found = /polygon\([^,]*?(-?[\d.]+)%[^,]*?\s[^,]*?(-?[\d.]+)%/.exec(
      getComputedStyle(el).clipPath,
    );
    return found ? 1 - Number(found[2]) / 100 : NaN;
  });

const far = (page: Page) =>
  page.evaluate(() => scrollY / (document.documentElement.scrollHeight - innerHeight));

test("the liquid stands as high as the page is far down", async ({ page }) => {
  await open(page);
  for (const share of [0.3, 0.6, 1]) {
    await page.evaluate(
      (at) =>
        scrollTo({
          top: (document.documentElement.scrollHeight - innerHeight) * at,
          behavior: "instant",
        }),
      share,
    );
    await expect(up(page)).toBeVisible();
    await expect
      .poll(async () => Math.abs((await level(page)) - (await far(page))))
      .toBeLessThan(0.02);
  }
});

test("hover and focus fill it to the top", async ({ page }) => {
  await open(page);
  await bottomAt(page, "#drop", 0.2);
  await expect(up(page)).toBeVisible();
  await up(page).hover();
  await expect.poll(() => level(page)).toBeGreaterThan(0.99);
  await page.mouse.move(5, 400);
  await expect.poll(() => level(page)).toBeLessThan(0.9);
  await up(page).focus();
  await page.keyboard.press("Shift");
  await expect.poll(() => level(page)).toBeGreaterThan(0.99);
});

test("over the contact section it is white on nothing", async ({ page }) => {
  await open(page);
  await bottomAt(page, "#drop", 0.2);
  await expect(up(page)).toBeVisible();
  await expect(up(page)).not.toHaveClass(/deep/);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(up(page)).toHaveClass(/deep/);
  await expect(up(page)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  // Full, but not a white spot. Under the mouse it is one, like the social links.
  const liquid = up(page).locator(".liquid");
  await expect(liquid).toHaveCSS("background-color", "rgba(255, 255, 255, 0.22)");
  await up(page).hover();
  await expect(liquid).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("without a free margin it has a ground of its own over contact", async ({ page }) => {
  // There it lies over content, also over the white email button.
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.evaluate(() => scrollBy({ top: -100, behavior: "instant" }));
  await expect(up(page)).toHaveClass(/deep/);
  await expect(up(page)).toHaveCSS("background-color", /^rgb\(/);
});

test("a click sends the drop upwards", async ({ page }) => {
  await open(page);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(up(page)).toBeVisible();
  // The class is there for 700 ms only, and a busy machine can look too late. So each change of it
  // is written down from before the click.
  await up(page).evaluate((el) => {
    const seen: boolean[] = ((window as unknown as { went: boolean[] }).went = []);
    new MutationObserver(() => seen.push(el.classList.contains("go"))).observe(el, {
      attributeFilter: ["class"],
    });
  });
  await link(page).click();
  const went = () => page.evaluate(() => (window as unknown as { went: boolean[] }).went);
  // It leaves, and then it is back.
  await expect.poll(async () => (await went()).includes(true)).toBe(true);
  await expect.poll(async () => (await went()).at(-1)).toBe(false);
});

/** What lies under the button, while the page goes up from its end in steps. */
const covered = (page: Page, content: string, step: number, stop: number) =>
  page.evaluate(
    async ([selector, by, most]) => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      const button = document.querySelector<HTMLElement>("a.up")!;
      const found: string[] = [];
      let seen = 0;
      // The last step first: the button shows on the way up.
      scrollTo({ top: document.body.scrollHeight, behavior: "instant" });
      await frame();
      for (let gone = 0; gone <= (most as number) && scrollY > 0; gone += by as number) {
        scrollBy({ top: -(by as number), behavior: "instant" });
        await frame();
        await frame();
        if (!button.classList.contains("on")) continue;
        seen++;
        // Its resting place: the way in is a scale.
        const b = button.getBoundingClientRect();
        const w = button.offsetWidth;
        const cx = b.left + b.width / 2;
        const cy = b.top + b.height / 2;
        const [left, right, top, bottom] = [cx - w / 2, cx + w / 2, cy - w / 2, cy + w / 2];
        const meets = (r: DOMRect) =>
          r.width > 4 &&
          r.height > 4 &&
          r.left < right - 0.5 &&
          r.right > left + 0.5 &&
          r.top < bottom - 0.5 &&
          r.bottom > top + 0.5;
        for (const root of document.querySelectorAll(selector as string)) {
          const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          while (texts.nextNode()) {
            const text = texts.currentNode as Text;
            if (!text.data.trim() || !text.parentElement!.checkVisibility()) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            if ([...range.getClientRects()].some(meets))
              found.push(`${Math.round(scrollY)}: ${text.data.trim().slice(0, 30)}`);
          }
          for (const el of root.querySelectorAll("a, button, input, img"))
            if (el.checkVisibility() && meets(el.getBoundingClientRect()))
              found.push(`${Math.round(scrollY)}: <${el.tagName}> ${el.className}`);
        }
      }
      return { seen, found: found.slice(0, 8) };
    },
    [content, step, stop] as const,
  );

/** Every section has come in, so that nothing is measured on its way. */
async function settled(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
}

// Between 768 and 939 px it shows for a moment only, like on touch, but still beside.
for (const width of [768, 1024, 1280, 1440, 1920, 2560]) {
  test(`with a mouse it never lies over content at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await settled(page);
    const { seen, found } = await covered(page, "main section:not(#drop), footer", 160, 1e6);
    expect(seen).toBeGreaterThan(5);
    expect(found).toEqual([]);
  });
}

for (const [width, height, touch] of [
  [320, 568, true],
  [390, 844, true],
  [844, 390, true],
  [768, 1024, false],
  [1440, 900, false],
] as const) {
  test.describe(`at ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch });
    test("it covers no line and no link of the footer", async ({ page }) => {
      await settled(page);
      const { seen, found } = await covered(page, "footer", 12, 420);
      expect(seen).toBeGreaterThan(5);
      expect(found).toEqual([]);
    });
  });
}

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("it is 44 px and goes away when the page rests", async ({ page }) => {
    await open(page);
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    test.skip(!coarse, "this engine does not emulate a coarse pointer");
    await bottomAt(page, "#drop", -0.5);
    await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    await page.evaluate(() => scrollBy({ top: -100, behavior: "instant" }));
    await expect(up(page)).toBeVisible();
    expect(await up(page).evaluate((el: HTMLElement) => [el.offsetWidth, el.offsetHeight])).toEqual(
      [44, 44],
    );
    await page.waitForTimeout(1500);
    await expect(up(page)).toBeVisible();
    // It is gone about 2.5 s after the scroll.
    await expect(up(page)).toBeHidden({ timeout: 2000 });
  });
});
