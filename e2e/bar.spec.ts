import { expect, test, type Page } from "@playwright/test";

const openButton = (page: Page) => page.getByRole("button", { name: "Open menu" });
const closeButton = (page: Page) => page.getByRole("button", { name: "Close menu" });

/** A click before React runs reaches no listener. */
async function hydrated(page: Page) {
  await page.waitForFunction(() => {
    const button = document.querySelector("#menu-btn");
    return !!button && Object.keys(button).some((key) => key.startsWith("__reactProps"));
  });
}

/** Whether the sheet of the menu covers the corner farthest from its button. */
const coversCorner = (page: Page) =>
  page.evaluate(() => !!document.elementFromPoint(2, innerHeight - 2)?.closest(".menu .paper"));

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
});

test("the page behind the open menu is inert", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  await openButton(page).click();

  for (const behind of ["#hero", "footer"])
    await expect(page.locator(behind)).toHaveAttribute("inert", "");
  await expect(page.locator("html")).toHaveClass(/(^| )locked( |$)/);
  const reached = await page.evaluate(() => {
    const link = document.querySelector<HTMLElement>("#hero a")!;
    link.focus();
    return document.activeElement === link;
  });
  expect(reached).toBe(false);
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 600);
  await page.evaluate(() => new Promise((done) => setTimeout(done, 200)));
  expect(await page.evaluate(() => scrollY)).toBe(0);

  // The button of the bar is not behind the menu.
  await closeButton(page).click();
  await expect(page.locator("#hero")).not.toHaveAttribute("inert", "");
  await expect(page.locator("html")).not.toHaveClass(/(^| )locked( |$)/);
  await expect(openButton(page)).toBeFocused();
});

// A clock of its own, so that the load of the machine does not decide the result.
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`the menu covers the last corner within 700 ms at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.install();
    await page.goto("/");
    await hydrated(page);
    await page.clock.pauseAt(new Date(Date.now() + 10_000));
    await openButton(page).click();

    await page.clock.runFor(150);
    expect(await coversCorner(page)).toBe(false);
    await page.clock.runFor(550);
    expect(await coversCorner(page)).toBe(true);
  });
}

test("a second click in the middle turns the menu round", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await hydrated(page);
  await page.clock.pauseAt(new Date(Date.now() + 10_000));
  await openButton(page).click();
  await page.clock.runFor(250);
  const sheet = page.locator(".menu .paper");
  await expect(sheet).toHaveCSS("clip-path", /^path\(/);
  // The page is made inert and locked only when the menu stands still.
  await expect(page.locator("#hero")).not.toHaveAttribute("inert", "");
  await expect(page.locator("html")).not.toHaveClass(/(^| )locked( |$)/);
  // The middle of what the drop covers now.
  const [x, y] = await page.evaluate(() => {
    let [sx, sy, n] = [0, 0, 0];
    for (let px = 5; px < innerWidth; px += 10)
      for (let py = 5; py < innerHeight; py += 10)
        if (document.elementFromPoint(px, py)?.closest(".menu .paper"))
          [sx, sy, n] = [sx + px, sy + py, n + 1];
    return [sx / n, sy / n];
  });
  await closeButton(page).click();

  // It turns round with the speed it has: it does not vanish and it does not jump.
  await page.clock.runFor(50);
  await expect(sheet).toHaveCSS("clip-path", /^path\(/);
  expect(
    await page.evaluate(
      ([px, py]) => !!document.elementFromPoint(px, py)?.closest(".menu .paper"),
      [x, y],
    ),
  ).toBe(true);

  for (let i = 0; i < 12; i++) {
    await page.clock.runFor(100);
    expect(await coversCorner(page), `after ${(i + 1) * 100} ms`).toBe(false);
  }
  await expect(page.locator("#site-menu")).toHaveCSS("visibility", "hidden");
  await expect(openButton(page)).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#hero")).not.toHaveAttribute("inert", "");
});

test("a link of the menu goes to its section and gives it the focus", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  await openButton(page).click();
  const link = page.getByTestId("menu-section-link").nth(1);
  const target = (await link.getAttribute("href"))!;
  await link.click();

  await expect(openButton(page)).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(target)).toBeFocused();
  await expect(page.locator(target)).toBeInViewport();
  expect(new URL(page.url()).hash).toBe(target);
});

test("a choice of colours spreads over the page and leaves the appearance menu open", async ({
  page,
}) => {
  await page.goto("/");
  await hydrated(page);
  const look = page.getByRole("button", { name: "Appearance settings" });
  await look.click();
  await page.getByRole("button", { name: "Ember", exact: true }).click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "ember");
  await expect(page.locator("html")).toHaveClass(/(^| )dark( |$)/);
  await expect(look).toHaveAttribute("aria-expanded", "true");

  await page.mouse.click(300, 500);
  await expect(look).toHaveAttribute("aria-expanded", "false");
  await look.click();
  await page.keyboard.press("Escape");
  await expect(look).toHaveAttribute("aria-expanded", "false");
  await expect(look).toBeFocused();
  await look.click();
  await page.mouse.move(400, 600);
  await page.mouse.wheel(0, 300);
  await expect(look).toHaveAttribute("aria-expanded", "false");
});

test("Animations off survives a reload, and the menu then opens at once", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  await page.getByRole("button", { name: "Appearance settings" }).click();
  await page.getByRole("switch", { name: "Animations" }).click();
  await expect(page.locator("html")).not.toHaveClass(/(^| )live( |$)/);

  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/(^| )live( |$)/);
  await hydrated(page);
  await openButton(page).click();
  expect(await coversCorner(page)).toBe(true);
});

test("the light of the glow follows the mouse", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  const light = page.locator("#glow i").nth(3);
  const place = () =>
    light.evaluate((el) => {
      const { m41, m42 } = new DOMMatrix(getComputedStyle(el).transform);
      return [m41, m42];
    });
  for (const [x, y] of [
    [200, 500],
    [1000, 200],
  ]) {
    await page.mouse.move(x, y);
    await expect
      .poll(async () => {
        await page.mouse.move(x, y);
        const [at, down] = await place();
        return Math.hypot(at - x, down - y);
      })
      .toBeLessThan(40);
  }
});

test("a .rise below the screen waits until it comes in, also one that arrives late", async ({
  page,
}) => {
  await page.goto("/");
  await hydrated(page);
  await page.evaluate(() => {
    const late = Object.assign(document.createElement("p"), { id: "late", className: "rise" });
    late.textContent = "Late";
    // Straight into <body>: React leaves a stranger there alone while it still hydrates.
    document.body.append(late);
  });
  const late = page.locator("#late");
  await expect(late).toHaveClass(/(^| )wait( |$)/);
  await late.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(late).not.toHaveClass(/(^| )wait( |$)/);
  await expect(late).toHaveCSS("opacity", "1");
});

test("the chosen entry of the menu is white on its pill, and every link fits a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await hydrated(page);
  await openButton(page).click();

  await expect(page.locator(".menu .pill .opt span").first()).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  );
  const foot = page.locator(".menu .menu-foot");
  await expect(foot.getByRole("link").last()).toBeInViewport({ ratio: 1 });
  await expect(foot).toBeInViewport({ ratio: 1 });
});

test("the logo jumps, then the page goes back to the top", async ({ page }) => {
  await page.goto("/");
  await hydrated(page);
  await page.evaluate(() => scrollTo({ top: 3000, behavior: "instant" }));
  const home = page.getByRole("link", { name: "Home", exact: true }).first();
  await home.click();

  const moving = () =>
    home.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((a) => (a as CSSAnimation).animationName)
        .filter(Boolean),
    );
  await expect.poll(moving).toContain("hop");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator("#hero")).toBeFocused();
});

test("a second choice in the middle of the spread counts, and the panel stays open", async ({
  page,
}) => {
  await page.goto("/");
  await hydrated(page);
  const look = page.getByRole("button", { name: "Appearance settings" });
  await look.click();
  // The place is read before: during a spread only <html> gets the pointer.
  const verdant = (await page.getByRole("button", { name: "Verdant" }).boundingBox())!;
  await page.getByRole("button", { name: "Ember", exact: true }).click();
  // Held in the middle, so that the load of the machine does not end it first.
  await page.waitForFunction(() => {
    const running = document
      .getAnimations()
      .filter((a) =>
        (a.effect as KeyframeEffect).pseudoElement?.startsWith("::view-transition-new"),
      );
    running.forEach((a) => a.pause());
    return running.length > 0;
  });

  await page.mouse.click(verdant.x + verdant.width / 2, verdant.y + verdant.height / 2);
  await expect(page.locator("html")).toHaveAttribute("data-palette", "verdant");
  await expect(look).toHaveAttribute("aria-expanded", "true");
  // The new choice spreads too. The first one is still paused, or gone.
  await page.waitForFunction(() =>
    document.getAnimations().some((a) => {
      const pseudo = (a.effect as KeyframeEffect).pseudoElement;
      return pseudo?.startsWith("::view-transition-new") && a.playState === "running";
    }),
  );
});

test("after a change of the screen size the menu still closes into its button", async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.clock.install();
  await page.goto("/");
  await hydrated(page);
  await page.clock.pauseAt(new Date(Date.now() + 10_000));
  await openButton(page).click();
  await page.clock.runFor(2000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await closeButton(page).click();
  await page.clock.runFor(34);

  // Below the bar, which lies above the menu.
  const covered = await page.evaluate(() =>
    [
      [2, 200],
      [innerWidth - 2, 200],
      [innerWidth / 2, innerHeight - 2],
      [innerWidth - 2, innerHeight - 2],
    ].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".menu .wave")),
  );
  expect(covered).toEqual([true, true, true, true]);
});

test("on a short screen the focused link of the menu is on the screen", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await hydrated(page);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  // The testimonials fold once the scroll rests, and the page gets shorter. Wait for that.
  let from = -1;
  await expect
    .poll(async () => from === (from = await page.evaluate(() => scrollY)), { intervals: [500] })
    .toBe(true);
  await openButton(page).focus();
  await page.keyboard.press("Enter");

  const current = page.locator(".menu .list > [aria-current]");
  await expect(current).toHaveAttribute("href", "#contact");
  await expect(current).toBeFocused();
  await expect(current).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(from);

  // The list keeps its scroll, so the next open has to scroll back: the link must clear the bar.
  await page.keyboard.press("Escape");
  await expect(page.locator("#site-menu")).toHaveCSS("visibility", "hidden");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await openButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(current).toHaveAttribute("href", "#hero");
  await expect(current).toBeFocused();
  await expect
    .poll(() =>
      current.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const bar = document.querySelector(".bar")!.getBoundingClientRect();
        return box.top >= bar.bottom && box.bottom <= innerHeight;
      }),
    )
    .toBe(true);
});

test("a wheel past the end of the appearance panel does not scroll the page", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await hydrated(page);
  const look = page.getByRole("button", { name: "Appearance settings" });
  await look.click();
  const panel = page.locator("#looks");
  await panel.hover();
  await expect(async () => {
    await page.mouse.wheel(0, 400);
    const left = await panel.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
    expect(left).toBeLessThan(1);
  }).toPass();
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, 400);
    await page.evaluate(() => new Promise((done) => setTimeout(done, 250)));
  }
  await expect(look).toHaveAttribute("aria-expanded", "true");
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("the Appearance button in the middle of a spread picks no option of a scrolled panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await hydrated(page);
  const look = page.getByRole("button", { name: "Appearance settings" });
  await look.click();
  // To the end: options that are scrolled out now lie over the bar, under the button.
  await page.locator("#looks").evaluate((el) => (el.scrollTop = el.scrollHeight));
  const button = (await look.boundingBox())!;
  await page.getByRole("button", { name: "Ember", exact: true }).click();
  await page.waitForFunction(() => {
    const running = document
      .getAnimations()
      .filter((a) =>
        (a.effect as KeyframeEffect).pseudoElement?.startsWith("::view-transition-new"),
      );
    running.forEach((a) => a.pause());
    return running.length > 0;
  });
  const chosen = () =>
    page.evaluate(() => {
      const { dataset, classList } = document.documentElement;
      return [dataset.palette, classList.contains("dark")];
    });

  await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
  await expect(look).toHaveAttribute("aria-expanded", "false");
  expect(await chosen()).toEqual(["ember", false]);
});
