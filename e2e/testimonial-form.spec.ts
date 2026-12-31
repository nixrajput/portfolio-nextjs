import { expect, test } from "@playwright/test";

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

// The form is a chunk of its own on the home page, loaded when a visitor reaches for the button.
test("the dialog of the home page shows the whole form", async ({ page }) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "Share your experience" });
  await open.scrollIntoViewIfNeeded();
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel(/name/i).first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: /submit testimonial/i })).toBeEnabled();
});
