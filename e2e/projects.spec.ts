import { expect, test, type Page } from "@playwright/test";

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
