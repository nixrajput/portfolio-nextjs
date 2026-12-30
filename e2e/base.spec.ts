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

test("the liquid fill runs in, in the built CSS too", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => {
    const button = Object.assign(document.createElement("button"), {
      id: "probe",
      className: "btn wet",
      textContent: "Probe",
    });
    button.style.cssText = "position:fixed;left:40px;top:200px;z-index:999";
    document.body.append(button);
  });
  const probe = page.locator("#probe");
  // Empty when the browser refused the @property rule.
  const start = await probe.evaluate((el) =>
    getComputedStyle(el.parentElement!).getPropertyValue("--fill-r"),
  );
  expect(start).not.toBe("");

  await probe.hover();
  const halfway = await probe.evaluate((el) => {
    const run = el
      .getAnimations()
      .find((a) => (a as CSSTransition).transitionProperty === "--fill-r");
    if (!run) return "no transition";
    run.pause();
    run.currentTime = 100;
    return getComputedStyle(el).getPropertyValue("--fill-r");
  });
  expect(parseFloat(halfway)).toBeGreaterThan(0);
  expect(parseFloat(halfway)).toBeLessThan(146);
});

test("a .rise shows without the bundles, and only .wait hides it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/(^| )live( |$)/);
  await page.evaluate(() => {
    for (const [id, className] of [
      ["probe-rise", "rise"],
      ["probe-wait", "rise wait"],
    ]) {
      document.body.append(Object.assign(document.createElement("p"), { id, className }));
    }
  });

  await expect(page.locator("#probe-rise")).toHaveCSS("opacity", "1");
  await expect(page.locator("#probe-wait")).toHaveCSS("opacity", "0");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#probe-wait")).toHaveCSS("opacity", "1");
});

test("accent text keeps 4.5:1 in every palette and theme", async ({ page }) => {
  // Not live: hover and focus are there at once.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => {
    const box = document.createElement("div");
    box.id = "probe";
    box.style.cssText = "position:fixed;inset:0;z-index:999;background:var(--bg)";
    for (const on of ["page", "card"]) {
      const part = document.createElement("div");
      part.dataset.on = on;
      part.style.cssText = `padding:24px;background:${on === "card" ? "var(--surface)" : "none"}`;
      part.innerHTML =
        '<a class="link wet" href="#probe">Text link</a><p class="label"><b>02</b> Label</p>';
      box.append(part);
    }
    document.body.append(box);
  });

  const ratio = (on: string, selector: string, washed: boolean) =>
    page.locator(`#probe [data-on="${on}"] ${selector}`).evaluate((el, washed) => {
      const paint = (layers: string[]) => {
        const context = document.createElement("canvas").getContext("2d")!;
        for (const layer of layers) {
          context.fillStyle = layer;
          context.fillRect(0, 0, 1, 1);
        }
        return context.getImageData(0, 0, 1, 1).data;
      };
      const luminance = (rgb: Uint8ClampedArray) =>
        [0, 1, 2]
          .map((i) => rgb[i] / 255)
          .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const under = [
        getComputedStyle(document.querySelector("#probe")!).backgroundColor,
        getComputedStyle(el.closest("[data-on]")!).backgroundColor,
        ...(washed ? [getComputedStyle(el, "::before").backgroundColor] : []),
      ];
      const back = luminance(paint(under));
      const text = luminance(paint([...under, getComputedStyle(el).color]));
      return (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05);
    }, washed);

  const seen: Record<string, number> = {};
  for (const theme of ["light", "dark"])
    for (const palette of ["iris", "glacier", "ember", "verdant", "magenta"]) {
      await page.evaluate(
        ([theme, palette]) => {
          const root = document.documentElement;
          root.classList.remove("light", "dark");
          root.classList.add(theme);
          if (palette === "iris") delete root.dataset.palette;
          else root.dataset.palette = palette;
        },
        [theme, palette],
      );
      for (const on of ["page", "card"]) {
        const link = page.locator(`#probe [data-on="${on}"] .link`);
        const key = `${theme} ${palette} ${on}`;
        await page.mouse.move(0, 800);
        await link.evaluate((el: HTMLElement) => el.blur());
        seen[`${key} link rest`] = await ratio(on, ".link", false);
        seen[`${key} label number`] = await ratio(on, ".label b", false);
        await link.hover();
        seen[`${key} link hover`] = await ratio(on, ".link", true);
        await page.mouse.move(0, 800);
        await page.keyboard.press("Shift");
        await link.focus();
        expect(await link.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
        seen[`${key} link focus`] = await ratio(on, ".link", true);
      }
    }

  const rounded = Object.entries(seen).map(([key, value]) => [key, Math.floor(value * 100) / 100]);
  console.log(JSON.stringify(Object.fromEntries(rounded)));
  expect(rounded.filter(([, value]) => (value as number) < 4.5)).toEqual([]);
});
