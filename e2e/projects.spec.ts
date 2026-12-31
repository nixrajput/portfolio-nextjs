import { expect, test, type Page } from "@playwright/test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

// Not one project is named: an admin can change them, and can switch the section off.
const picks = (page: Page) => page.locator("#projects .pick");
const rows = (page: Page) => page.locator("#projects .proj");
const all = (page: Page) => page.locator("#projects .more button");

async function open(page: Page) {
  await page.goto("/");
  await expect(page.locator("#projects")).toBeAttached();
  // The button shows when the script of the section is here.
  await expect(all(page)).toBeVisible();
  await page.locator("#projects").evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
}

test("quick view opens from its card, Escape closes it, the focus goes back", async ({ page }) => {
  await open(page);
  const card = picks(page).first();
  const button = card.getByRole("button", { name: /^Quick view:/ });
  const title = await card.getByRole("heading").textContent();

  await button.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: title! });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".panel")).toBeFocused();
  // The flight is over when the sheet no longer clips.
  await expect(dialog.locator(".sheet")).toHaveCSS("clip-path", "none");
  await expect(dialog.locator(".panel .art > svg")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/locked/);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await expect(page.locator("html")).not.toHaveClass(/locked/);
  await expect(card).toHaveCSS("clip-path", "none");
});

test("a click beside the panel and the close button close it", async ({ page }) => {
  await open(page);
  const dialog = page.getByRole("dialog");
  for (const shut of [
    () => page.mouse.click(10, 10),
    () => dialog.getByRole("button", { name: "Close" }).click(),
  ]) {
    await picks(page)
      .first()
      .getByRole("button", { name: /^Quick view:/ })
      .click();
    await expect(dialog.locator(".sheet")).toHaveCSS("clip-path", "none");
    await shut();
    await expect(dialog).toBeHidden();
  }
});

test("a failed /art request leaves the plain tile, not an empty box", async ({ page }) => {
  await page.route("**/art/*", (route) => route.fulfill({ status: 500, body: "no" }));
  await open(page);
  const row = rows(page).first();
  const title = await row.getByRole("heading").textContent();

  await row.getByRole("heading").click();
  await expect(page.getByRole("dialog").locator(".art .plain strong")).toHaveText(title!);
});

test("a list project loads its drawing with ids of its own", async ({ page }) => {
  await open(page);
  await rows(page)
    .first()
    .getByRole("button", { name: /^Quick view:/ })
    .click();

  const svg = page.getByRole("dialog").locator(".panel .art > svg");
  await expect(svg).toBeVisible();
  // Only the drawings of this section and of the dialog: the rest of the page is not its business.
  const clashes = await page.evaluate(() => {
    const all = [...document.querySelectorAll("[id]")].map((el) => el.id);
    const mine = [...document.querySelectorAll("#projects [id], .quick [id]")].map((el) => el.id);
    return mine.filter((id) => all.indexOf(id) !== all.lastIndexOf(id));
  });
  expect(clashes).toEqual([]);
});

test("the filter and the button change what the list shows", async ({ page }) => {
  await open(page);
  const total = await rows(page).count();
  const shown = rows(page).filter({ visible: true });
  const folded = await shown.count();
  expect(folded).toBeLessThan(total);

  await expect(all(page)).toHaveText(`Show all ${total}`);
  await all(page).click();
  await expect(shown).toHaveCount(total);
  await all(page).click();
  await expect(shown).toHaveCount(folded);
  // Folding keeps the button where the mouse is.
  await expect(all(page)).toBeInViewport();

  const chip = page
    .getByRole("group", { name: /filter projects/i })
    .getByRole("button")
    .nth(1);
  const count = Number(await chip.locator("small").textContent());
  await chip.click();
  await expect(shown).toHaveCount(count);
  await expect(page.locator("#projects [role=status]")).toHaveText(/shown$/);
  // Nothing stays pinned after the glide.
  await expect(page.locator("#projects .proj[style*='absolute']")).toHaveCount(0);
});

test("no sideways scroll, also with one long word in a title", async ({ page }) => {
  for (const width of [320, 390, 768, 1440, 3440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await page
      .locator("#projects h3")
      .evaluateAll((titles) => titles.forEach((h3) => (h3.textContent = "W".repeat(60))));
    const spill = await page.evaluate(
      () =>
        [...document.querySelectorAll("#projects, #projects .pick, #projects .proj")].filter(
          (el) => el.scrollWidth > el.clientWidth + 1,
        ).length,
    );
    expect(spill, `${width}px`).toBe(0);
  }
});

test("without motion the dialog opens and closes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const card = picks(page).first();
  await card.getByRole("button", { name: /^Quick view:/ }).click();
  await expect(page.getByRole("dialog").locator(".sheet")).toHaveCSS("clip-path", "none");
  await expect(card).toHaveCSS("clip-path", "none");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("folding glides every row that stays, from where it stood", async ({ page }) => {
  await open(page);
  await all(page).click();
  await expect(rows(page).filter({ visible: true })).toHaveCount(await rows(page).count());
  await all(page).scrollIntoViewIfNeeded();

  await all(page).click();
  // The page scrolls back up to keep the button, so each row that stays has moved on the screen.
  const [stay, gliding] = await rows(page).evaluateAll((els) => {
    const left = els.filter(
      (el) => !(el as HTMLElement).hidden && !el.hasAttribute("data-leaving"),
    );
    return [left.length, left.filter((el) => el.getAnimations().length).length];
  });
  expect(stay).toBeLessThan(await rows(page).count());
  expect(gliding).toBe(stay);
});

const quick = async (page: Page) => {
  await picks(page)
    .first()
    .getByRole("button", { name: /^Quick view:/ })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".sheet")).toHaveCSS("clip-path", "none");
  return dialog;
};

test("Tab goes round inside quick view, in both directions", async ({ page, browserName }) => {
  // Safari moves over links and buttons with Option and Tab, not with Tab alone.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await open(page);
  const stops = (await quick(page)).locator(".panel").locator("a, button");
  const n = await stops.count();
  for (let i = 0; i <= n; i++) {
    await page.keyboard.press(tab);
    await expect(stops.nth(i % n)).toBeFocused();
  }
  await page.keyboard.press(`Shift+${tab}`);
  await expect(stops.last()).toBeFocused();
});

test("a wide screenshot keeps its shape on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const dialog = await quick(page);
  // No project has to have a screenshot: this one stands in for it, 16 by 9.
  const [width, height] = await dialog.locator(".body").evaluate(async (body) => {
    const src =
      "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='900'/>";
    body.insertAdjacentHTML("beforeend", `<div class="shots"><img width="352" height="220"></div>`);
    const img = body.querySelector<HTMLImageElement>(".shots:last-child img")!;
    img.src = src;
    await img.decode();
    return [img.clientWidth, img.clientHeight];
  });
  expect(height).toBe(220);
  expect(Math.abs(width! - 391)).toBeLessThanOrEqual(1);
});

test("a row that is on its way out cannot take the focus", async ({ page }) => {
  await open(page);
  const inert = await page.evaluate(() => {
    // The last chip is the rarest language, so rows that show now have to leave.
    [...document.querySelectorAll<HTMLElement>("#projects .sift > .opt")].at(-1)!.click();
    return [...document.querySelectorAll<HTMLElement>("#projects .proj[data-leaving]")].map(
      (row) => row.inert,
    );
  });
  expect(inert.length).toBeGreaterThan(0);
  expect(inert).not.toContain(false);
  await expect(page.locator("#projects .proj[inert]")).toHaveCount(0);
});

for (const width of [1440, 390])
  test(`a reload or a step back below the list keeps the place at ${width}`, async ({ page }) => {
    const next = page.locator("#projects ~ section").first();
    const top = () => next.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    const shown = rows(page).filter({ visible: true });
    // Another port of this machine stands for another site: from there the browser loads the page anew.
    const site = createServer((_, answer) => answer.end("<title>another site</title>"));
    await new Promise<void>((ready) => site.listen(0, "127.0.0.1", ready));
    const back = async () => {
      await page.goto(`http://127.0.0.1:${(site.address() as AddressInfo).port}/`);
      await page.goBack();
    };

    await page.setViewportSize({ width, height: 900 });
    for (const opened of [false, true])
      for (const leave of [() => page.reload(), back]) {
        await open(page);
        if (opened && (await all(page).getAttribute("aria-expanded")) === "false")
          await all(page).click();
        // The section after the list glides with it: its place counts when it is still.
        await expect.poll(() => next.evaluate((el) => el.getAnimations().length)).toBe(0);
        await next.evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
        const [was, count] = [await top(), await shown.count()];

        await leave();
        await expect(all(page)).toBeVisible();
        const what = opened ? "opened" : "folded";
        await expect(shown, what).toHaveCount(count);
        await expect.poll(async () => Math.abs((await top()) - was), what).toBeLessThanOrEqual(2);
      }
    site.close();
  });

test("a visitor who scrolls before the script arrives is not pulled back", async ({
  page,
  browserName,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await page.evaluate(() => window.scrollTo({ top: 3000, behavior: "instant" }));

    // A slow connection: the page is there, the bundles are not.
    let send = () => {};
    const held = new Promise<void>((done) => (send = done));
    await page.route("**/_next/static/**/*.js", async (route) => {
      await held;
      await route.continue();
    });
    await page.reload({ waitUntil: "commit" });
    const at = () => page.evaluate(() => Math.round(scrollY));
    // Until its script is here the page stands where the browser put it, which is near, not exact.
    // WebKit returns to the old place only when the page has loaded, so it still stands at the top.
    if (browserName !== "webkit") await expect.poll(at).toBeGreaterThan(2900);
    await page.waitForTimeout(500);
    const from = await at();
    await page.mouse.wheel(0, 2000);
    await expect.poll(at).toBe(from + 2000);

    send();
    await expect(all(page)).toBeVisible();
    // Longer than the two frames after which the script sets a place a second time.
    await page.waitForTimeout(500);
    expect(await at(), `${width}px`).toBe(from + 2000);
    await page.unrouteAll();
  }
});

test("after a reload, a later visit inside the site starts at the top", async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.scrollTo({ top: 3000, behavior: "instant" }));
  await page.goto("/testimonials/new");
  await page.reload();
  // A route that is asked for before the router is up is lost.
  await page.waitForLoadState("networkidle");
  await page.evaluate(() =>
    (window as unknown as { next: { router: { push(to: string): void } } }).next.router.push("/"),
  );
  await expect(all(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => Math.round(scrollY))).toBeLessThan(10);
});

test("a count that is running prints its number", async ({ page }) => {
  await page.goto("/");
  const number = page.locator("#projects .counts .num").first();
  // As Num leaves it mid-run: the true number unseen below the running one.
  await number.evaluate((el: HTMLElement) => {
    el.classList.add("run");
    el.dataset.now = "0";
  });
  await expect(number.locator("> span")).toHaveCSS("opacity", "0");
  await page.emulateMedia({ media: "print" });
  await expect(number.locator("> span")).toHaveCSS("opacity", "1");
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("every row shows, and no button that does nothing", async ({ page }) => {
    await page.goto("/");
    await expect(rows(page).first()).toBeVisible();
    await expect(rows(page).filter({ visible: true })).toHaveCount(await rows(page).count());
    await expect(page.locator("#projects .view").filter({ visible: true })).toHaveCount(0);
    await expect(page.locator("#projects .sift")).toBeHidden();
  });
});
