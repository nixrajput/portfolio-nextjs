import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

// The full view of the portrait. It names nobody: an admin can change the name and the photo.
// Not by role: the open dialog hides the page from a screen reader.
const portrait = (page: Page) => page.locator("#about .face button");
const dialog = (page: Page) => page.getByRole("dialog", { name: /^Portrait of/ });
const pic = (page: Page) => page.locator("#about .face .pic");

async function open(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => {
    const button = document.querySelector("#about .face button");
    return !!button && Object.keys(button).some((key) => key.startsWith("__reactProps"));
  });
  await expect(portrait(page)).toHaveAccessibleName(/^View portrait of/);
  await portrait(page).evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await expect
    .poll(() => page.locator("#about .face img").evaluate((i: HTMLImageElement) => i.complete))
    .toBe(true);
}

/** The flight is over when the sheet no longer clips. */
const rested = (page: Page) =>
  expect(dialog(page).locator(".sheet")).toHaveCSS("clip-path", "none");

async function shutAndCheck(page: Page) {
  await expect(dialog(page)).toBeHidden();
  await expect(portrait(page)).toBeFocused();
  await expect(page.locator("html")).not.toHaveClass(/locked/);
  // The living edge is back, and nothing of the flight stays on it.
  await expect(pic(page)).not.toHaveCSS("clip-path", "inset(50%)");
  await expect(page.locator("#about .face .near")).toHaveCSS("opacity", "1");
  await expect(page.locator(".quick")).toHaveCount(0);
}

for (const [width, height] of [
  [390, 844],
  [844, 390],
  [320, 568],
  [1440, 900],
  [2560, 1440],
] as const) {
  test(`it opens as a leaf inside the screen at ${width}x${height}`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await portrait(page).click();
    await rested(page);

    const panel = dialog(page).locator(".panel");
    await expect(panel).toBeFocused();
    await expect(page.locator("html")).toHaveClass(/locked/);
    await expect(portrait(page)).toHaveAttribute("data-covered", "true");
    await expect(dialog(page).locator(".frame")).toHaveCSS("border-radius", "96px 28px");

    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    // As large as the screen allows, and centred.
    expect(box.width).toBeCloseTo(Math.min(800, width - 24, height * 0.88), 0);
    expect(box.x + box.width / 2).toBeCloseTo(width / 2, 0);
    expect(box.y + box.height / 2).toBeCloseTo(height / 2, 0);

    const shut = dialog(page).getByRole("button", { name: "Close" });
    const button = (await shut.boundingBox())!;
    expect([button.width, button.height]).toEqual([44, 44]);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width);
    expect(button.y).toBeGreaterThanOrEqual(box.y);

    const large = dialog(page).getByRole("img", { name: /^Portrait of/ });
    await expect(large).toHaveAttribute("src", /q=90/);
    await expect.poll(() => large.evaluate((i: HTMLImageElement) => i.naturalWidth)).not.toBe(0);

    // Safari moves over links and buttons with Option and Tab, not with Tab alone.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(shut).toBeFocused();
    await page.keyboard.press("Escape");
    await shutAndCheck(page);
  });
}

for (const [name, w, h] of [
  ["tall", 400, 900],
  ["wide", 900, 400],
] as const) {
  test(`a ${name} photo keeps its proportions`, async ({ page }) => {
    const body = await sharp({
      create: { width: w, height: h, channels: 3, background: "#4a7" },
    })
      .png()
      .toBuffer();
    await page.route("**/_next/image*", (route) =>
      route.fulfill({ contentType: "image/png", body }),
    );
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width: width!, height: height! });
      await open(page);
      await portrait(page).click();
      await rested(page);
      const box = (await dialog(page).locator(".panel").boundingBox())!;
      expect(box.width / box.height).toBeCloseTo(w / h, 1);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width!);
      expect(box.y + box.height).toBeLessThanOrEqual(height!);
    }
  });
}

test("the small picture stands in until the large one is there", async ({ page }) => {
  await open(page);
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  // Only the large one: a route turns the cache off, so the small one is asked for again.
  const onPage = await page
    .locator("#about .face img")
    .evaluate((i: HTMLImageElement) => i.currentSrc);
  await page.route(/_next\/image/, async (route) => {
    if (route.request().url() !== onPage) await held;
    await route.continue();
  });
  await portrait(page).click();
  await rested(page);
  const stand = dialog(page).locator(".lo img");
  expect(await stand.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(
    true,
  );
  const [panel, small] = await Promise.all([
    dialog(page).locator(".panel").boundingBox(),
    stand.boundingBox(),
  ]);
  expect(small).toEqual(panel);
  release();
});

test("the close button and a click beside the photo close it", async ({ page }) => {
  await open(page);
  for (const shut of [
    () => page.mouse.click(10, 10),
    () => dialog(page).getByRole("button", { name: "Close" }).click(),
  ]) {
    await portrait(page).click();
    await rested(page);
    await shut();
    await shutAndCheck(page);
  }
});

test("it grows out of the portrait, along its edge", async ({ page }) => {
  await open(page);
  const from = (await pic(page).boundingBox())!;
  // The first frame: the sheet is clipped by a path that lies where the portrait is.
  const first = await portrait(page).evaluate(
    (button: HTMLElement) =>
      new Promise<number[]>((done) => {
        new MutationObserver((_, watch) => {
          const clip = document.querySelector<HTMLElement>(".quick .sheet")?.style.clipPath;
          if (!clip?.startsWith("path(")) return;
          watch.disconnect();
          const n = [...clip.matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));
          const xs = n.filter((_, i) => i % 2 === 0);
          const ys = n.filter((_, i) => i % 2 === 1);
          done([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
        }).observe(document.body, { subtree: true, childList: true, attributes: true });
        button.click();
      }),
  );
  const near = from.width * 0.06;
  expect(Math.abs(first[0]! - from.x)).toBeLessThan(near);
  expect(Math.abs(first[1]! - from.y)).toBeLessThan(near);
  expect(Math.abs(first[2]! - (from.x + from.width))).toBeLessThan(near);
  expect(Math.abs(first[3]! - (from.y + from.height))).toBeLessThan(near);
});

test("Escape in the middle of the opening flows it back", async ({ page }) => {
  await open(page);
  await portrait(page).click();
  await expect(dialog(page).locator(".sheet")).toHaveCSS("clip-path", /^path/);
  await page.keyboard.press("Escape");
  await shutAndCheck(page);
});

test("Tab never leaves the dialog, in either direction", async ({ page, browserName }) => {
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await open(page);
  // Shift from the panel itself first, then from the close button, both ways.
  for (const keys of [[`Shift+${tab}`], [tab, tab, `Shift+${tab}`, `Shift+${tab}`]]) {
    await portrait(page).click();
    await rested(page);
    await expect(dialog(page).locator(".panel")).toBeFocused();
    const at = await page.evaluate(() => {
      const w = window as unknown as { outside: string[] };
      w.outside = [];
      document.addEventListener("focusin", (event) => {
        const el = event.target as Element;
        if (!el.closest(".quick")) w.outside.push(el.outerHTML.slice(0, 80));
      });
      return scrollY;
    });
    for (const key of keys) {
      await page.keyboard.press(key);
      await expect(dialog(page).locator(":focus")).toHaveCount(1);
    }
    expect(await page.evaluate(() => (window as unknown as { outside: string[] }).outside)).toEqual(
      [],
    );
    expect(await page.evaluate(() => scrollY)).toBe(at);
    await page.keyboard.press("Escape");
    await shutAndCheck(page);
  }
});

test("a double click leaves it open", async ({ page }) => {
  await open(page);
  // A place of the portrait that the open photo does not cover, or the second click proves nothing.
  const box = (await portrait(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  const side = Math.min(800, width - 24, height * 0.88);
  const left = (width - side) / 2;
  const x = box.x < left - 30 ? box.x + 25 : box.x + box.width - 25;
  expect(x < left || x > left + side).toBe(true);
  await page.mouse.click(x, box.y + box.height / 2);
  // A slow second click: the photo has flown away from under the mouse.
  await rested(page);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  // A flight back would have started by now.
  await page.waitForTimeout(300);
  await rested(page);
  await expect(dialog(page)).toBeVisible();
});

test("motion that ends while it is open leaves no old edge", async ({ page }) => {
  await open(page);
  await expect(pic(page)).toHaveCSS("clip-path", /^path/);
  await portrait(page).click();
  await rested(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("html")).not.toHaveClass(/live/);
  await page.keyboard.press("Escape");
  await shutAndCheck(page);
  expect(await pic(page).evaluate((el) => el.style.clipPath)).toBe("");
});

test("with animations off it opens and closes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await portrait(page).click();
  await rested(page);
  await expect(pic(page)).not.toHaveCSS("clip-path", "inset(50%)");
  await page.keyboard.press("Escape");
  await shutAndCheck(page);
});

test("a swipe down takes the photo with it and closes, a short one does not", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await portrait(page).click();
  await rested(page);
  const frame = dialog(page).locator(".frame");
  const at = (await frame.boundingBox())!;

  // Made by hand, so that each engine gets the same finger.
  const finger = (type: string, y: number) =>
    frame.evaluate(
      (el, [kind, top]) =>
        el.dispatchEvent(
          new PointerEvent(kind as string, {
            bubbles: true,
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            clientX: 195,
            clientY: top as number,
          }),
        ),
      [type, y] as const,
    );

  await finger("pointerdown", 400);
  await finger("pointermove", 440);
  expect((await frame.boundingBox())!.y).toBeCloseTo(at.y + 40, 0);
  // A finger that rests before it lifts is no flick.
  await page.waitForTimeout(400);
  await finger("pointerup", 440);
  await expect.poll(async () => (await frame.boundingBox())!.y).toBeCloseTo(at.y, 0);
  await expect(dialog(page)).toBeVisible();

  await finger("pointerdown", 400);
  await finger("pointermove", 560);
  await finger("pointerup", 560);
  await shutAndCheck(page);
});
