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
  await closeButton(page).click();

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
