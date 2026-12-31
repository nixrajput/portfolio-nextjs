import { expect, test, type Page } from "@playwright/test";

test("testimonial form page loads", async ({ page }) => {
  await page.goto("/testimonials/new");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/share your experience/i);
});

test("honeypot field is present and invisible to users", async ({ page }) => {
  await page.goto("/testimonials/new");
  const honeypot = page.locator('input[name="website"]');
  await expect(honeypot).toHaveCount(1);
  // The honeypot wrapper is positioned off-screen (left: -9999px) + aria-hidden.
  // The input itself isn't display:none but its bounding box should be off-screen.
  const box = await honeypot.boundingBox();
  // Off-screen: x will be deeply negative (around -9999px from viewport)
  const isOffScreen = box === null || box.x < -100;
  expect(isOffScreen).toBe(true);
});

test("form has required fields for name, relationship, and content", async ({ page }) => {
  await page.goto("/testimonials/new");
  await expect(page.getByLabel(/your name/i)).toBeVisible();
  await expect(page.getByLabel(/how do you know me/i)).toBeVisible();
  await expect(page.getByLabel(/your testimonial/i)).toBeVisible();
});

test("the page submits and thanks the sender", async ({ page }) => {
  // Stubbed: no testimonial is stored and no mail leaves the machine.
  let posts = 0;
  await page.route("**/api/testimonials", (route) => {
    posts += 1;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/testimonials/new");

  const submit = page.getByRole("button", { name: /submit testimonial/i });
  await expect(submit).toBeEnabled();
  await page.getByLabel(/your name/i).fill("Jane Smith");
  await page.getByLabel(/your email/i).fill("jane@example.test");
  await page.getByLabel(/how do you know me/i).fill("Colleague");
  await page.getByLabel(/your testimonial/i).fill("A".repeat(25));
  await submit.click();

  // Filtered: the dev server's "Compiling..." badge is a status too.
  await expect(page.getByRole("status").filter({ hasText: /thank you/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /thank you/i })).toBeFocused();
  await expect(submit).toHaveCount(0);
  expect(posts).toBe(1);
});

// The form and the files of the page are chunks. A chunk can be slow or missing.
const CHUNKS = "**/_next/static/chunks/**";
const share = (page: Page) => page.getByRole("link", { name: "Share your experience" });

/** The home page, once React runs. A click before that follows the link. */
async function home(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => {
    const link = document.querySelector("#testimonials .more a");
    return !!link && Object.keys(link).some((key) => key.startsWith("__reactProps"));
  });
}

test("before the scripts run, the button leads to the form page", async ({ page }) => {
  await page.route(CHUNKS, (route) => route.abort());
  await page.goto("/");
  await share(page).click();
  await expect(page).toHaveURL(/\/testimonials\/new$/);
});

// The form is a chunk of its own on the home page, loaded when a visitor reaches for the button.
test("the dialog of the home page shows the whole form", async ({ page }) => {
  await home(page);
  await share(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel(/name/i).first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: /submit testimonial/i })).toBeEnabled();
});

test("the button says that it is busy until the form is there", async ({ page }) => {
  await home(page);
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route(CHUNKS, async (route) => {
    await held;
    await route.continue();
  });
  await share(page).click();
  await expect(share(page)).toHaveAttribute("aria-busy", "true");
  await share(page).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  release();
  await expect(page.getByRole("dialog").getByLabel(/your name/i)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.locator("#testimonials [aria-busy]")).toHaveCount(0);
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
    await expect(dialog.getByLabel(/your name/i)).toBeVisible();
    if (way === "Escape") await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(share(page)).toBeFocused();
  });
}
