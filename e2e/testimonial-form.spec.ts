import { expect, test, type Locator, type Page } from "@playwright/test";

// Every test answers /api/testimonials itself. No testimonial is stored and no mail leaves.
const API = "**/api/testimonials";
const WORDS =
  "We built a sample project together. Nikhil asked the right questions first and finished early.";
const ME = {
  name: "Example Person",
  email: "person@example.test",
  relationship: "Colleague",
  content: WORDS,
};

async function answer(page: Page, status = 201, body: object = { ok: true }) {
  const posts: string[] = [];
  await page.route(API, (route) => {
    posts.push(route.request().method());
    return route.fulfill({ status, json: body });
  });
  return posts;
}

const submitOf = (root: Page | Locator) =>
  root.getByRole("button", { name: /submit testimonial|try again/i });

async function form(page: Page) {
  await page.goto("/testimonials/new");
  await expect(submitOf(page)).toBeEnabled();
}

async function fill(root: Page | Locator, values: Partial<typeof ME> = ME) {
  const labels = {
    name: "Your name",
    email: "Your email",
    relationship: "How do you know me?",
    content: "Your testimonial",
  };
  for (const [key, value] of Object.entries(values))
    await root.getByLabel(labels[key as keyof typeof ME], { exact: true }).fill(value);
}

const preview = (page: Page) => page.locator(".share-form .ahead");
const before = (el: Locator) => el.evaluate((n) => getComputedStyle(n, "::before").content);
const problem = (page: Page) => page.locator("#t-problem");

/** A wide photo, so that it can be moved sideways. */
async function photo(page: Page, width = 900, height = 600) {
  const data = await page.evaluate(
    ([w, h]) => {
      const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const g = c.getContext("2d")!;
      g.fillStyle = "#e2837a";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#1f3a5f";
      g.fillRect(w / 3, h / 3, w / 3, h / 2);
      return c.toDataURL("image/png").split(",")[1];
    },
    [width, height],
  );
  return { name: "me.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

const choose = async (page: Page, file: Parameters<Locator["setInputFiles"]>[0]) =>
  page.locator('.share-form input[type="file"]').setInputFiles(file);

/** Counts the object URLs that are not released yet. */
async function watchUrls(page: Page) {
  await page.addInitScript(() => {
    const open = new Set<string>();
    const make = URL.createObjectURL.bind(URL);
    const drop = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (b) => {
      const url = make(b);
      open.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      open.delete(url);
      drop(url);
    };
    Object.assign(window, { openUrls: () => open.size });
  });
  return () => page.evaluate(() => (window as unknown as { openUrls(): number }).openUrls());
}

// The 18 states of the mock-up, in its order.

test("state 1, empty form: the preview says what comes where", async ({ page }) => {
  await form(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Share your experience");
  for (const label of ["Your name", "Your email", "How do you know me?", "Your testimonial"])
    await expect(page.getByLabel(label, { exact: true })).toHaveValue("");
  expect(await before(preview(page).locator("blockquote .w"))).toContain("Your words stand here");
  expect(await before(preview(page).locator("figcaption strong"))).toContain("Your name");
  expect(await before(preview(page).locator("figcaption small"))).toContain("How you know me");
  await expect(preview(page).locator(".who-drop b svg")).toHaveCount(1);
  await expect(page.locator(".share-form .step-bead.full")).toHaveCount(0);
  await expect(page.getByText(/characters? left/)).toHaveCount(0);
});

test("state 2, typing: the card follows and the tube fills", async ({ page }) => {
  await form(page);
  await fill(page);
  await expect(preview(page).locator("blockquote")).toHaveText(WORDS);
  await expect(preview(page).locator("figcaption strong")).toHaveText("Example Person");
  await expect(preview(page).locator("figcaption small")).toHaveText("Colleague");
  await expect(preview(page).locator(".who-drop b")).toHaveText("EP");
  await expect(preview(page).locator(".who-row")).toBeVisible();
  await expect(page.getByRole("button", { name: "Colleague", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".share-form .step-bead.full")).toHaveCount(2);

  await page.getByRole("button", { name: "Open source contributor" }).click();
  await expect(page.getByLabel("How do you know me?")).toHaveValue("Open source contributor");
  await expect(preview(page).locator("figcaption small")).toHaveText("Open source contributor");
});

test("state 3, error at one field, and it goes when the field is right", async ({ page }) => {
  await form(page);
  await fill(page, { name: "Example Person", email: "person@example" });
  await page.getByLabel("How do you know me?").focus();
  const email = page.getByLabel("Your email");
  const message = page.getByText("Enter an email address like name@example.com.");
  await expect(message).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(/Kept private.*Enter an email address/);
  await expect(page.getByText(/answers need a change/)).toHaveCount(0);
  await email.fill("person@example.test");
  await expect(message).toHaveCount(0);
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
});

test("state 4, errors after Submit: a summary with links to the fields", async ({ page }) => {
  const posts = await answer(page);
  await form(page);
  await fill(page, { name: "E", relationship: "Colleague", content: "Great work." });
  await submitOf(page).click();

  const summary = page.getByRole("alert").filter({ hasText: "answers need a change" });
  await expect(summary).toContainText("3 answers need a change");
  await expect(summary.getByRole("link")).toHaveText([
    "Your name",
    "Your email",
    "Your testimonial",
  ]);
  await expect(page.getByLabel("Your name")).toBeFocused();
  await expect(page).toHaveTitle(/^Error: /);
  await summary.getByRole("link", { name: "Your testimonial" }).click();
  await expect(page.getByLabel("Your testimonial")).toBeFocused();
  await expect(page.getByText("Write a little more, at least 9 characters.")).toBeVisible();
  expect(posts).toEqual([]);

  await fill(page);
  await expect(summary).toHaveCount(0);
  await expect(page).not.toHaveTitle(/^Error: /);
});

test("state 5, near the limit: the characters that are left", async ({ page }) => {
  await form(page);
  await fill(page, { ...ME, content: "a".repeat(962) });
  await expect(page.getByText("38 characters left")).toBeVisible();
});

test("state 6, too long: the field says how much to cut", async ({ page }) => {
  await form(page);
  await fill(page, { ...ME, content: "a".repeat(1010) });
  await expect(page.getByText("Shorten your text by 10 characters.")).toBeVisible();
  await expect(page.getByLabel("Your testimonial")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/characters? left/)).toHaveCount(0);
});

test("state 7, photo: moved by mouse and keyboard, zoomed by the slider", async ({ page }) => {
  await form(page);
  await choose(page, await photo(page));
  const lens = page.getByRole("group", { name: /drag it or use the arrow keys/i });
  const img = lens.locator("img");
  await expect(lens).toBeVisible();
  await lens.scrollIntoViewIfNeeded();
  const style = () => img.evaluate((el) => el.style.transform + el.style.width);

  const start = await style();
  const box = (await lens.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2);
  await page.mouse.up();
  const dragged = await style();
  expect(dragged).not.toBe(start);

  await lens.focus();
  await page.keyboard.press("ArrowLeft");
  expect(await style()).not.toBe(dragged);

  const width = await img.evaluate((el) => el.clientWidth);
  await page.getByRole("slider", { name: "Zoom" }).fill("2");
  await expect.poll(() => img.evaluate((el) => el.clientWidth)).toBeGreaterThan(width * 1.9);
  // The card has the photo while it is moved.
  await expect(preview(page).locator(".who-drop img")).toHaveAttribute("src", /^data:image\/jpeg/);
});

test("state 8, photo in its place: 512 px are sent and every URL is released", async ({ page }) => {
  const urls = await watchUrls(page);
  await answer(page);
  await form(page);
  await page.evaluate(() => {
    const real = window.fetch;
    window.fetch = async (input, init) => {
      const file = init?.body instanceof FormData ? init.body.get("image") : null;
      if (file instanceof File) {
        const bitmap = await createImageBitmap(file);
        Object.assign(window, { sent: [bitmap.width, bitmap.height, file.type] });
      }
      return real(input, init);
    };
  });
  await fill(page);
  await choose(page, await photo(page, 1400, 1200));
  await page.getByRole("button", { name: "Use this photo" }).click();
  await expect(page.getByRole("button", { name: "Move or zoom" })).toBeFocused();
  await expect(page.getByRole("img", { name: "Your photo" })).toBeVisible();

  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: /add a photo/i })).toBeFocused();
  expect(await urls()).toBe(0);
  await expect(preview(page).locator(".who-drop img")).toHaveCount(0);

  await choose(page, await photo(page, 1400, 1200));
  await choose(page, await photo(page, 1400, 1200));
  await expect.poll(urls).toBe(1);
  await submitOf(page).click();
  await expect(page.getByRole("heading", { name: "Thank you - truly" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { sent: unknown }).sent)).toEqual([
    512,
    512,
    "image/jpeg",
  ]);
  await expect.poll(urls).toBe(0);
});

test("state 9, photo too large: said at once", async ({ page }) => {
  await form(page);
  await choose(page, {
    name: "big.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(4 * 1024 * 1024),
  });
  await expect(page.getByRole("alert").filter({ hasText: "MB" })).toHaveText(
    "Choose a picture under 4 MB.",
  );
  await expect(page.getByRole("button", { name: /add a photo/i })).toBeVisible();
});

test("state 10, not a photo: said at once", async ({ page }) => {
  const urls = await watchUrls(page);
  await form(page);
  const file = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") };
  await choose(page, file);
  await expect(page.getByText("Choose a JPG, PNG, WebP, AVIF or GIF photo.")).toBeVisible();
  await choose(page, { name: "a.png", mimeType: "image/png", buffer: Buffer.from("no picture") });
  await expect(page.getByText("We couldn't open this photo. Choose another one.")).toBeVisible();
  expect(await urls()).toBe(0);
});

test("state 11, links: a button for each, the field comes when it is wanted", async ({ page }) => {
  await form(page);
  await fill(page);
  const add = page.getByRole("group", { name: "Add a link" });
  await expect(page.getByLabel("LinkedIn", { exact: true })).toHaveCount(0);
  await add.getByRole("button", { name: "LinkedIn" }).click();
  await expect(page.getByLabel("LinkedIn", { exact: true })).toBeFocused();
  await expect(add.getByRole("button", { name: "LinkedIn" })).toHaveCount(0);
  await page.getByLabel("LinkedIn", { exact: true }).fill("example-person");
  await add.getByRole("button", { name: "Website" }).click();
  await page.getByLabel("Website", { exact: true }).fill("example");
  await page.getByLabel("Your name").focus();
  await expect(page.getByText("Enter a full address like https://yoursite.com.")).toBeVisible();
  // Only a link that is right stands on the card.
  await expect(preview(page).locator(".ql a")).toHaveCount(1);

  await page.getByRole("button", { name: "Remove Website" }).click();
  await expect(add.getByRole("button", { name: "Website" })).toBeFocused();
  await expect(page.getByLabel("Website", { exact: true })).toHaveCount(0);
  for (const name of ["GitHub", "X", "Instagram", "Website"])
    await add.getByRole("button", { name, exact: true }).click();
  await expect(add).toHaveCount(0);
});

test("state 12, submitting: a second click sends nothing", async ({ page }) => {
  let posts = 0;
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(API, async (route) => {
    posts += 1;
    await held;
    await route.fulfill({ status: 201, json: { ok: true } });
  });
  await form(page);
  await fill(page);
  const button = page.locator(".share-form button[type=submit]");
  await button.click();
  await expect(button).toHaveText(/submitting/i);
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".share-form form")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator(".share-form .steps")).toHaveAttribute("inert");
  await expect(page.getByRole("status").filter({ hasText: "Submitting" })).toBeAttached();
  await button.click({ force: true });
  await page.keyboard.press("Enter");
  release();
  await expect(page.getByRole("heading", { name: "Thank you - truly" })).toBeVisible();
  expect(posts).toBe(1);
});

test("state 13, no network: the text stays", async ({ page, context }) => {
  await form(page);
  await fill(page);
  await context.setOffline(true);
  await submitOf(page).click();
  await expect(problem(page)).toContainText("You are offline");
  await expect(problem(page)).toContainText("Your text is safe here. Connect again, then send it.");
  await expect(problem(page)).toBeFocused();
  await expect(submitOf(page)).toHaveText("Try again");
  await expect(page.getByLabel("Your testimonial")).toHaveValue(WORDS);
});

test("state 14, server error: no word from the server", async ({ page }) => {
  await answer(page, 500, { error: "BLOB_READ_WRITE_TOKEN is not set" });
  await form(page);
  await fill(page);
  await submitOf(page).click();
  await expect(problem(page)).toContainText("Something went wrong. Try again.");
  await expect(problem(page)).not.toContainText("BLOB");
  await expect(submitOf(page)).toHaveText("Try again");
});

test("state 15, too many tries", async ({ page }) => {
  await answer(page, 429, { error: "Too many submissions. Try again later." });
  await form(page);
  await fill(page);
  await submitOf(page).click();
  await expect(problem(page)).toContainText("Too many tries");
  await expect(problem(page)).toContainText("Your text is safe here. Try again in an hour.");
  await expect(submitOf(page)).toHaveText("Submit testimonial");
});

test("state 16, sent: a drop takes the card, and the draft is forgotten", async ({ page }) => {
  const posts = await answer(page);
  await form(page);
  await fill(page);
  await submitOf(page).click();
  await expect(page.locator(".away")).toBeAttached();
  const done = page.getByRole("heading", { name: "Thank you - truly" });
  await expect(done).toBeFocused();
  await expect(page.getByText("Your words mean a lot.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to the site" }).last()).toHaveAttribute(
    "href",
    "/#testimonials",
  );
  await expect(page.locator(".away")).toHaveCount(0);
  await expect(page.locator(".share-form form")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("testimonial-draft"))).toBeNull();
  expect(posts).toEqual(["POST"]);
});

// The dialog of the home page.

const share = (page: Page) => page.getByRole("link", { name: "Share your experience" });

/** The home page, once React runs. A click before that follows the link. */
async function home(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => {
    const link = document.querySelector("#testimonials .more a");
    return !!link && Object.keys(link).some((key) => key.startsWith("__reactProps"));
  });
}

async function opened(page: Page) {
  await share(page).click();
  const dialog = page.getByRole("dialog");
  await expect(submitOf(dialog)).toBeEnabled();
  return dialog;
}

const close = async (page: Page) => {
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};

test("state 17, already sent: the dialog says so, and another one can be written", async ({
  page,
}) => {
  await answer(page);
  await home(page);
  const dialog = await opened(page);
  await fill(dialog);
  await submitOf(dialog).click();
  await expect(dialog.getByRole("heading", { name: "Thank you - truly" })).toBeFocused();
  await expect(dialog).toHaveAccessibleName("Thank you - truly");
  await dialog.getByRole("button", { name: "Back to the site" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(share(page)).toBeFocused();

  await share(page).click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName("You already sent one");
  await page.getByRole("button", { name: "Write another one" }).click();
  await expect(page.getByRole("dialog").getByLabel("Your name")).toBeFocused();
  await expect(page.getByRole("dialog").getByLabel("Your name")).toHaveValue("");
});

test("state 18, the text is kept after closing, without the email and the photo", async ({
  page,
}) => {
  const urls = await watchUrls(page);
  await home(page);
  let dialog = await opened(page);
  await fill(dialog);
  await dialog.getByRole("button", { name: "GitHub" }).click();
  await dialog.getByLabel("GitHub", { exact: true }).fill("example-person");
  await choose(page, await photo(page));
  await expect.poll(urls).toBe(1);
  await close(page);
  expect(await urls()).toBe(0);
  expect(await page.evaluate(() => sessionStorage.getItem("testimonial-draft"))).not.toContain(
    ME.email,
  );

  dialog = await opened(page);
  await expect(dialog.getByText("We kept your text")).toBeVisible();
  await expect(dialog.getByLabel("Your name")).toHaveValue(ME.name);
  await expect(dialog.getByLabel("Your testimonial")).toHaveValue(WORDS);
  await expect(dialog.getByLabel("GitHub", { exact: true })).toHaveValue("example-person");
  await expect(dialog.getByLabel("Your email")).toHaveValue("");
  await expect(dialog.getByRole("button", { name: /add a photo/i })).toBeVisible();

  await dialog.getByRole("button", { name: "Start again" }).click();
  await expect(dialog.getByLabel("Your name")).toHaveValue("");
  await expect(dialog.getByLabel("Your name")).toBeFocused();
  await expect(dialog.getByLabel("GitHub", { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("We kept your text")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("testimonial-draft"))).toBeNull();
});

// A second testimonial must not go out while the first one is on its way.
for (const [ends, status] of [
  ["is accepted", 201],
  ["fails", 500],
] as const) {
  test(`closed and opened while it sends: one request, which ${ends}`, async ({ page }) => {
    let posts = 0;
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route(API, async (route) => {
      posts += 1;
      await held;
      await route.fulfill({ status, json: { ok: status === 201 } });
    });
    await home(page);
    let dialog = await opened(page);
    await fill(dialog);
    await submitOf(dialog).click();
    await expect.poll(() => posts).toBe(1);
    await close(page);

    await share(page).click();
    dialog = page.getByRole("dialog");
    const button = dialog.locator("button[type=submit]");
    await expect(button).toHaveText(/submitting/i);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(dialog.getByLabel("Your testimonial")).toHaveValue(WORDS);
    // A key, not a click: the dialog still grows from the button, and a click there lands outside.
    await button.press("Enter");
    release();

    if (status === 201) {
      await expect(page.getByRole("heading", { name: "Thank you - truly" })).toBeFocused();
    } else {
      await expect(problem(page)).toContainText("Something went wrong. Try again.");
      await expect(button).toHaveText("Try again");
    }
    expect(posts).toBe(1);
  });
}

test("closed while it sends, and it fails: the next opening tells of it", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(API, async (route) => {
    await held;
    await route.fulfill({ status: 500, json: {} });
  });
  await home(page);
  let dialog = await opened(page);
  await fill(dialog);
  await choose(page, await photo(page));
  await dialog.getByRole("button", { name: "Use this photo" }).click();
  await submitOf(dialog).click();
  await close(page);
  const failed = page.waitForResponse(API);
  release();
  await failed;
  await expect(page.getByRole("dialog")).toHaveCount(0);

  dialog = await opened(page);
  await expect(dialog.getByText("Your testimonial was not sent")).toBeInViewport();
  await expect(
    dialog.getByText("Enter your email address and choose your photo again."),
  ).toBeVisible();
  await expect(problem(page)).toContainText("Something went wrong. Try again.");
  await expect(dialog.getByLabel("Your testimonial")).toHaveValue(WORDS);
});

/** The control with the focus, and the share of it that the dialog and its last row leave in sight. */
const focusIn = (page: Page) =>
  page.evaluate(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    await frame();
    await frame();
    const el = document.activeElement as HTMLElement;
    const area = document.querySelector(".share-scroll")!;
    const row = area.querySelector(".send")!;
    const name = `${el.id} ${el.getAttribute("aria-label") ?? ""} ${el.textContent}`.trim();
    if (!area.contains(el) || row.contains(el)) return { name, shown: 1 };
    const box = el.getBoundingClientRect();
    const view = area.getBoundingClientRect();
    const end = Math.min(view.bottom, row.getBoundingClientRect().top);
    const height = Math.min(box.bottom, end) - Math.max(box.top, view.top);
    return { name, shown: height / Math.min(box.height, view.height) };
  });

/** Goes once around the dialog, and tells which controls are not in sight while they have the focus. */
async function coveredOnTheWay(page: Page, key: string) {
  const covered: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press(key);
    const now = await focusIn(page);
    if (seen.has(now.name)) break;
    seen.add(now.name);
    if (now.shown < 0.98) covered.push(`${now.name}: ${now.shown.toFixed(2)}`);
  }
  expect(seen.size).toBeGreaterThan(20);
  return covered;
}

for (const [width, height] of [
  [390, 844],
  [844, 390],
  [390, 664],
  [320, 568],
  [320, 256],
  [1280, 720],
] as const) {
  test(`the focused field is never under the button at ${width}x${height}`, async ({
    page,
    browserName,
  }) => {
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await answer(page, 500);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    await home(page);
    const dialog = await opened(page);
    expect(await coveredOnTheWay(page, tab)).toEqual([]);

    await fill(dialog);
    await submitOf(dialog).click();
    await expect(problem(page)).toBeFocused();
    await expect(problem(page)).toBeInViewport({ ratio: 0.98 });
    expect(await coveredOnTheWay(page, `Shift+${tab}`)).toEqual([]);

    // A send with an answer that is not right goes to its field.
    await dialog.getByLabel("Your testimonial").fill("Too short.");
    await dialog.locator("button[type=submit]").scrollIntoViewIfNeeded();
    await submitOf(dialog).click();
    await expect(dialog.getByLabel("Your testimonial")).toBeFocused();
    await expect.poll(async () => (await focusIn(page)).shown).toBeGreaterThan(0.98);
  });
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const)
  test(`the end of the dialog keeps its distance, and no box stands behind the card at ${width} px`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width, height });
    await home(page);
    const dialog = await opened(page);
    await dialog.locator(".share-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
    const gap = await dialog.locator(".send").evaluate((send) => {
      const last = [...document.querySelectorAll(".share-box .steps, .share-box .ahead")];
      const ends = last.map((el) => el.getBoundingClientRect().bottom);
      return send.getBoundingClientRect().top - Math.max(...ends);
    });
    expect(gap).toBeGreaterThanOrEqual(24);
    await expect(dialog.locator(".real")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });

// The preview is the real card.

const stylesOf = (card: Locator) =>
  card.evaluate((el) => {
    const read = (selector: string, keys: string[]) => {
      const style = getComputedStyle(selector ? el.querySelector(selector)! : el);
      // Under a zoom a computed length can be a few hundredths off, also around a half pixel.
      return keys.map((key) =>
        style
          .getPropertyValue(key)
          .replace(/^[\d.]+px$/, (v) => `${Math.round(parseFloat(v) * 10) / 10}px`),
      );
    };
    const text = ["font-family", "font-size", "font-weight", "line-height", "color"];
    return {
      card: read("", ["border-radius", "padding-top", "padding-left"]),
      words: read("blockquote", text),
      name: read("figcaption strong", text),
      relationship: read("figcaption small", text),
      drop: read(".who-drop i + i", ["width", "border-radius", "background-image"]),
    };
  });

for (const width of [1440, 390]) {
  test(`the preview has the same styles as the card on the home page at ${width}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const real = page.locator("#testimonials .voices");
    const styles = await stylesOf(real);
    const wide = await real.evaluate((el) => (el as HTMLElement).offsetWidth);

    await form(page);
    await fill(page);
    const card = preview(page).locator(".voices");
    expect(await stylesOf(card)).toEqual(styles);
    // Without motion the site has no names and no arrows under the card.
    await expect(card.locator(".who-row")).toBeHidden();
    // Laid out as wide as on the site, then zoomed to fill its box.
    const size = await preview(page)
      .locator(".real")
      .evaluate((box) => {
        const part = box.firstElementChild as HTMLElement;
        return {
          box: box.clientWidth,
          layout: parseFloat(part.style.width),
          zoom: Number(part.style.zoom),
          painted: part.firstElementChild!.getBoundingClientRect().width,
        };
      });
    expect(Math.abs(size.layout - wide)).toBeLessThan(1);
    expect(size.zoom).toBeCloseTo(Math.min(1.12, size.box / size.layout), 3);
    expect(Math.abs(size.painted - size.layout * size.zoom)).toBeLessThan(2);
  });
}

// The page and the button of the home page.

test("honeypot field is present and invisible to users", async ({ page }) => {
  await page.goto("/testimonials/new");
  const honeypot = page.locator('input[name="website"]');
  await expect(honeypot).toHaveCount(1);
  await expect(honeypot).toHaveAttribute("tabindex", "-1");
  const box = await honeypot.boundingBox();
  expect(box === null || box.x < -100 || box.width <= 1).toBe(true);
});

test("the page has a way back to the site", async ({ page }) => {
  await page.goto("/testimonials/new");
  await expect(page.getByRole("link", { name: "Back to the site" })).toHaveAttribute(
    "href",
    "/#testimonials",
  );
  await expect(page.getByRole("button", { name: "Appearance settings" })).toBeVisible();
  await expect(page.locator(".no-script")).toHaveCount(0);
  await expect(submitOf(page)).toHaveCSS("background-image", /gradient/);
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test("the page says so, and gives another way", async ({ page }) => {
    await page.goto("/testimonials/new");
    // Not by its text: Playwright finds no text in a noscript element.
    const line = page.locator(".no-script");
    await expect(line).toBeVisible();
    await expect(line).toHaveText(/^This form needs JavaScript\. Turn it on, then reload/);
    await expect(line.getByRole("link")).toHaveAttribute("href", "/#contact");
    await expect(page.getByRole("link", { name: "Back to the site" })).toBeVisible();
    await expect(page.locator("#look")).toBeHidden();
    const button = page.getByRole("button", { name: "Submit testimonial" });
    await expect(button).toBeDisabled();
    await expect(button).toHaveCSS("background-image", "none");
  });
});

// The form and the files of the page are chunks. A chunk can be slow or missing.
const CHUNKS = "**/_next/static/chunks/**";

test("before the scripts run, the button leads to the form page", async ({ page }) => {
  await page.route(CHUNKS, (route) => route.abort());
  await page.goto("/");
  await share(page).click();
  await expect(page).toHaveURL(/\/testimonials\/new$/);
});

test("the dialog of the home page shows the whole form", async ({ page }) => {
  await home(page);
  const dialog = await opened(page);
  await expect(dialog.getByRole("heading", { name: "Share your experience" })).toBeFocused();
  await expect(dialog.getByLabel("Your testimonial")).toBeVisible();
  await expect(dialog.locator(".real")).toBeVisible();
});

test("the button shows that it loads until the form is there", async ({ page }) => {
  await home(page);
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(CHUNKS, async (route) => {
    await held;
    await route.continue();
  });
  await share(page).click();
  await expect(share(page)).toHaveAttribute("aria-busy", "true");
  await expect(share(page).locator(".drops")).toBeVisible();
  await share(page).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  release();
  await expect(page.getByRole("dialog").getByLabel("Your name")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.locator("#testimonials [aria-busy], #testimonials .drops")).toHaveCount(0);
});

test("a form that cannot load leads to the page with the same form", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await home(page);
  await page.route(CHUNKS, (route) => route.abort());
  // The early load starts here and fails.
  await share(page).focus();
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);

  await share(page).click();
  await expect(page).toHaveURL(/\/testimonials\/new$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/share your experience/i);
});

for (const way of ["Escape", "the close button"]) {
  test(`the focus goes back to the button after ${way}`, async ({ page }) => {
    await home(page);
    await share(page).focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Your name")).toBeVisible();
    if (way === "Escape") await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(share(page)).toBeFocused();
  });
}
