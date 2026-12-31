import { expect, test, type Page } from "@playwright/test";

// The end of the page: services, support, FAQ, contact and footer. It needs these sections switched
// on, as in the seed. Nothing here names a service or a question: an admin can change them.
const cards = (page: Page) => page.locator("#services .svc:has(> .svc-turn)");
const card = (page: Page) => cards(page).first();
const turn = (page: Page) => card(page).locator(".svc-turn");
const to = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
const tops = (page: Page) =>
  page.evaluate(() =>
    ["services", "support", "faq", "contact"].map((id) =>
      Math.round(document.getElementById(id)!.getBoundingClientRect().top),
    ),
  );

/** What is in view has come in. A reload before that restores short by the way it still has to go. */
const settled = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll(".rise")]
          .filter((el) => el.getBoundingClientRect().top < innerHeight * 0.9)
          .every((el) => getComputedStyle(el).transform === "none"),
      ),
    )
    .toBe(true);

async function open(page: Page) {
  await page.goto("/");
  // Set when the script of the cards is here.
  await expect(card(page)).toHaveAttribute("data-ready", "");
}

/** The share of the card that its flood covers, seen in the middle of its first view. */
const flooded = (page: Page) =>
  card(page).evaluate((el) => {
    const box = el.querySelector("svg.sv")!.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return !!hit?.closest(".flood");
  });

test("a service card opens and closes as a whole, and its arrow turns", async ({ page }) => {
  await open(page);
  await to(page, "#services");
  await expect(turn(page)).toHaveAttribute("aria-expanded", "false");
  await expect(card(page).locator(".tale")).toBeHidden();
  await expect(turn(page).locator("svg")).toHaveCSS("transform", "none");

  // A click far from the button, on the drawing.
  await card(page).locator("svg.sv").click();
  await expect(turn(page)).toHaveAttribute("aria-expanded", "true");
  await expect(card(page).locator(".tale")).toBeVisible();
  await expect(turn(page).locator("svg")).toHaveCSS("transform", "matrix(-1, 0, 0, -1, 0, 0)");
  await expect.poll(() => flooded(page)).toBe(true);

  await page.keyboard.press("Tab");
  await turn(page).focus();
  await page.keyboard.press("Escape");
  await expect(turn(page)).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => flooded(page)).toBe(false);
  await page.keyboard.press("Enter");
  await expect(turn(page)).toHaveAttribute("aria-expanded", "true");
});

// Chrome selects nothing for a drag from just above the first line, so only the way of the mouse
// tells it from a click.
test("a drag from above the first line of an open card keeps it open", async ({ page }) => {
  await open(page);
  await to(page, "#services");
  await turn(page).click();
  const still = () =>
    card(page).evaluate((el) =>
      el.getAnimations({ subtree: true }).every((a) => !("transitionProperty" in a)),
    );
  await expect.poll(still).toBe(true);
  const line = await card(page)
    .locator(".tale")
    .evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const { x, y } = range.getClientRects()[0];
      return { x, y: y - 4 };
    });
  await page.mouse.move(line.x - 8, line.y);
  await page.mouse.down();
  await page.mouse.move(line.x + 150, line.y, { steps: 5 });
  await page.mouse.up();
  await expect(turn(page)).toHaveAttribute("aria-expanded", "true");
});

/** A point in the middle of the given letter of the full text of the first card. */
const letter = (page: Page, at: number) =>
  card(page)
    .locator(".tale")
    .evaluate((el, at) => {
      const range = document.createRange();
      range.setStart(el.firstChild!, at);
      range.setEnd(el.firstChild!, at + 1);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }, at);
const still = (page: Page) =>
  expect
    .poll(() =>
      card(page).evaluate((el) =>
        el.getAnimations({ subtree: true }).every((a) => !("transitionProperty" in a)),
      ),
    )
    .toBe(true);

test("a click with a shaky hand selects a letter and still closes the card", async ({ page }) => {
  await open(page);
  await to(page, "#services");
  await turn(page).click();
  await still(page);
  // Across the middle of a letter, which is what selects it.
  const { x, y } = await letter(page, 2);
  await page.mouse.move(x - 1.5, y);
  await page.mouse.down();
  await page.mouse.move(x + 1.5, y);
  await page.mouse.up();
  await expect(turn(page)).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => String(getSelection()))).toBe("");
});

test("a double click on a word turns the card once", async ({ page }) => {
  await open(page);
  await to(page, "#services");
  await turn(page).click();
  await still(page);
  const { x, y } = await letter(page, 2);
  await page.mouse.dblclick(x, y);
  await still(page);
  await expect(turn(page)).toHaveAttribute("aria-expanded", "false");
});

test("the drawings of the services run while they are in view", async ({ page }) => {
  await open(page);
  const drawing = card(page).locator("svg.sv");
  await expect(drawing).not.toHaveClass(/play/);
  await to(page, "#services");
  await expect(drawing).toHaveClass(/play/);
  const running = () =>
    drawing.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .some((a) => a.playState === "running" && a.effect!.getTiming().iterations === Infinity),
    );
  await expect.poll(running).toBe(true);
});

test("a card is open until its script runs, and folding moves nothing", async ({ page }) => {
  await page.route(/\.js(\?|$)/, (route) => route.abort());
  await page.goto("/");
  await expect(card(page).locator(".tale")).toBeVisible();
  await expect(turn(page)).toBeHidden();
  const size = () =>
    page.locator("#services").evaluate((el) => Math.round(el.getBoundingClientRect().height));
  const before = await size();

  await page.unroute(/\.js(\?|$)/);
  await open(page);
  await expect(cards(page).last()).toHaveAttribute("data-folded", "");
  expect(await size()).toBe(before);
});

for (const [name, selector] of [
  ["in the middle of the services", "#services article >> nth=3"],
  ["at the question list", "#faq"],
  ["at the end of the page", "footer"],
]) {
  test(`a reload ${name} keeps the place`, async ({ page }) => {
    await open(page);
    await to(page, selector);
    await settled(page);
    // WebKit notes the scroll position only after a moment: a reload sooner than about 300 ms
    // after a jump goes to the top, also on a plain page without a script.
    await page.waitForTimeout(500);
    const before = await tops(page);
    await page.reload();
    await expect(card(page)).toHaveAttribute("data-ready", "");
    // Retried: the browser restores the place when the page has its height.
    await expect.poll(() => tops(page)).toEqual(before);
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a service shows its first view and, below it, all of its text", async ({ page }) => {
    await page.goto("/");
    await expect(turn(page)).toBeHidden();
    await expect(card(page).locator(".tale")).toBeVisible();
    const first = (await card(page).locator(".first").boundingBox())!;
    const flood = (await card(page).locator(".flood").boundingBox())!;
    expect(flood.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
  });

  test("a question opens", async ({ page }) => {
    await page.goto("/");
    const question = page.locator("#faq details").first();
    await expect(question.locator("p")).toBeHidden();
    await question.locator("summary").click();
    await expect(question.locator("p")).toBeVisible();
  });
});

test("printing shows all of each service", async ({ page }) => {
  await open(page);
  await expect(card(page).locator(".tale")).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(card(page).locator(".tale")).toBeVisible();
  await expect(card(page).locator(".flood")).toHaveCSS("clip-path", "none");
});

test("a question opens to its full height", async ({ page }) => {
  await page.goto("/");
  await to(page, "#faq");
  const question = page.locator("#faq details").first();
  const height = () => question.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  const closed = await height();
  await question.locator("summary").click();
  await expect.poll(height).toBeGreaterThan(closed + 30);
  await question.locator("summary").click();
  await expect.poll(height).toBe(closed);
});

test("the surface of the contact section is a wave, and moves with the scroll", async ({
  page,
}) => {
  await open(page);
  const contact = page.locator("#contact");
  await to(page, "#contact");
  const surface = () => contact.evaluate((el) => getComputedStyle(el).clipPath);
  await expect.poll(surface).toMatch(/^path\(/);
  const still = await surface();
  await page.mouse.wheel(0, -200);
  await expect.poll(surface).not.toBe(still);
});

test("switching motion off on an open page stills the surface", async ({ page }) => {
  await open(page);
  await to(page, "#contact");
  const contact = page.locator("#contact");
  await expect(contact).toHaveCSS("clip-path", /^path\(/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(contact).toHaveCSS("clip-path", /^ellipse\(/);
});

for (const [name, link] of [
  ["the email button", "#contact .mail"],
  ["a social link of the footer", "footer .social a"],
]) {
  test(`${name} has a white ring under the keyboard`, async ({ page }) => {
    await page.goto("/");
    const target = page.locator(link).first();
    // After a key press, a focus counts as one of the keyboard.
    await page.keyboard.press("Shift");
    await target.focus();
    await expect(target).toHaveCSS("outline-style", "solid");
    await expect(target).toHaveCSS("outline-color", "rgb(255, 255, 255)");
  });
}

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the surface is a still curve, and the card opens at once", async ({ page }) => {
    await open(page);
    await expect(page.locator("#contact")).toHaveCSS("clip-path", /^ellipse\(/);
    await to(page, "#services");
    await turn(page).click();
    await expect(card(page).locator(".flood")).toHaveCSS("transition-duration", "0s");
  });
});

for (const [name, link] of [
  ["the email button", "#contact .mail"],
  ["a social link of Contact", "#contact .social a"],
  ["a social link of the footer", "footer .social a"],
]) {
  test(`${name} fills with the liquid and stays readable`, async ({ page }) => {
    await page.goto("/");
    await to(page, "footer");
    const target = page.locator(link).first();
    await target.scrollIntoViewIfNeeded();
    const look = () =>
      target.evaluate((el) => {
        const style = getComputedStyle(el);
        const liquid = getComputedStyle(el, "::before");
        return { ink: style.color, fill: liquid.clipPath, edge: style.borderTopColor };
      });
    const rest = await look();
    await target.hover();
    await expect.poll(async () => (await look()).fill).toMatch(/^circle\(146%/);
    await expect.poll(async () => (await look()).ink).not.toBe(rest.ink);
    // The white edge of the email button stays.
    if (link.endsWith(".mail")) expect((await look()).edge).toBe("rgb(255, 255, 255)");
  });
}

test("the logo of the footer goes back to the top", async ({ page }) => {
  await page.goto("/");
  await to(page, "footer");
  await page.locator("footer a.logo").click();
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
});

test("nothing scrolls sideways on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  const wide = await page
    .locator("#services, #support, #faq, #contact, footer")
    .evaluateAll((parts) =>
      parts.flatMap((part) =>
        [...part.querySelectorAll("a, button, summary, h2, h3, p, article")]
          .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth)
          .map((el) => el.textContent?.slice(0, 30)),
      ),
    );
  expect(wide).toEqual([]);
});
