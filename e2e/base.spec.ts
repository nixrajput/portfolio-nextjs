import { expect, test } from "@playwright/test";

test("a utility class beats a base class", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    for (const [id, classes] of [
      ["probe-btn", "btn"],
      ["probe-p0", "btn p-0"],
    ]) {
      const button = Object.assign(document.createElement("button"), { id, className: classes });
      button.textContent = "Probe";
      document.body.append(button);
    }
  });

  // The first line proves that base.css is on the page, so the second one can fail.
  await expect(page.locator("#probe-btn")).toHaveCSS("padding", "0px 20px");
  await expect(page.locator("#probe-p0")).toHaveCSS("padding", "0px");
});

for (const { system, saved, live } of [
  { system: "no-preference", saved: null, live: true },
  { system: "reduce", saved: null, live: false },
  { system: "reduce", saved: "on", live: true },
  { system: "no-preference", saved: "off", live: false },
] as const) {
  test(`motion is ${live ? "on" : "off"}: system ${system}, saved ${saved}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: system });
    if (saved) await page.addInitScript((value) => localStorage.setItem("motion", value), saved);
    // No bundle runs, so only the inline script can set the class.
    await page.route("**/*.js", (route) => route.abort());
    await page.goto("/");

    const html = page.locator("html");
    if (live) await expect(html).toHaveClass(/(^| )live( |$)/);
    else await expect(html).not.toHaveClass(/(^| )live( |$)/);
  });
}
