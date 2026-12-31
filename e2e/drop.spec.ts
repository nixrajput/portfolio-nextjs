import { encode } from "next-auth/jwt";
import { expect, test, type Page } from "@playwright/test";
import { sayLines, widthOf } from "../src/lib/say";

const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
  { width: 2560, height: 1440 },
];
// The first is the tagline of the site, as the server sends it.
const TEXTS = {
  "the tagline of the site": null,
  "one long word": "Supercalifragilisticexpialidocious work",
  "40 wide letters": "MMMMMMMM WWWWWWWW MMMMMMMM WWWWWWWW",
  Hindi: "सोचो, बनाओ और दुनिया तक पहुँचाओ",
};
// The bar comes before the page, so this is the dot of its logo.
const DOT = 'circle[cx="21"][r="2.2"]';

/** The home page with motion, after React runs: the script has then set the style of the sea. */
async function open(page: Page) {
  await page.goto("/");
  await expect(page.locator("#drop .sea")).toHaveAttribute("style", /visibility/);
}

/** Puts another sentence into section 2, with the markup of Drop. A test below holds them equal. */
async function say(page: Page, text: string) {
  const { lines, width, few } = sayLines(text);
  const words = lines.flat();
  const vars = {
    "--c": width,
    "--l": lines.length,
    "--pc": few ? widthOf(words) : width,
    "--pl": few ? words.length : lines.length,
  };
  await page.locator("#drop .says").evaluateAll(
    (boxes, { lines, few, vars }) => {
      const span = (text: string) =>
        Object.assign(document.createElement("span"), { textContent: text });
      for (const box of boxes) {
        box.setAttribute("class", few ? "says few" : "says");
        for (const [name, value] of Object.entries(vars))
          (box as HTMLElement).style.setProperty(name, String(value));
        box.replaceChildren(
          ...lines.flatMap((line, i) => {
            const row = span(line.length > 1 ? "" : line[0]);
            if (line.length > 1)
              row.append(...line.flatMap((word, j) => (j ? [" ", span(word)] : [span(word)])));
            return i ? [" ", row] : [row];
          }),
        );
      }
    },
    { lines, few, vars },
  );
}

/** Scrolls to a part of the run of section 2: 0 is the pinned start, 1 its end. */
async function scrollRun(page: Page, part: number) {
  await page.evaluate((part) => {
    const drop = document.querySelector<HTMLElement>("#drop")!;
    const run = drop.offsetHeight - drop.querySelector<HTMLElement>(".pin")!.offsetHeight;
    const top = drop.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.round(top + run * part), behavior: "instant" });
  }, part);
}

/** How many different transforms an element has in the next frames, after a scroll of the run. */
function moves(page: Page, selector: string, part: number) {
  return page.evaluate(
    async ([selector, part]) => {
      const drop = document.querySelector<HTMLElement>("#drop")!;
      const run = drop.offsetHeight - drop.querySelector<HTMLElement>(".pin")!.offsetHeight;
      const top = drop.getBoundingClientRect().top + scrollY;
      const el = document.querySelector<HTMLElement>(selector as string)!;
      const seen = new Set<string>();
      scrollTo({ top: Math.round(top + run * (part as number)), behavior: "instant" });
      for (let i = 0; i < 40; i++) {
        await new Promise(requestAnimationFrame);
        seen.add(el.style.transform);
      }
      return seen.size;
    },
    [selector, part] as const,
  );
}

/** The boxes of the letters that leave the screen or the pinned part. */
function outside(page: Page) {
  return page.evaluate(() => {
    const pin = document.querySelector("#drop .pin")!.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const walker = document.createTreeWalker(
      document.querySelector("#drop p.say")!,
      NodeFilter.SHOW_TEXT,
    );
    const out: string[] = [];
    let seen = 0;
    while (walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      for (const r of range.getClientRects()) {
        seen++;
        if (r.left < 0 || r.right > width || r.top < pin.top - 1 || r.bottom > pin.bottom + 1)
          out.push(
            `${walker.currentNode.textContent}: ${[r.left, r.right, r.top, r.bottom].map(Math.round)}`,
          );
      }
    }
    return seen ? out : ["no text"];
  });
}

const sea = (page: Page) => page.locator("#drop .sea");

/** The sea is painted: it shows and has the outline of the drop. */
async function expectPainted(page: Page) {
  await expect(sea(page)).toHaveCSS("visibility", "visible");
  await expect(sea(page)).toHaveCSS("clip-path", /^path\(/);
}

/** True when the four corners below the bar belong to the sea. Hit tests respect clip-path. */
async function covers(page: Page) {
  const style = await page.addStyleTag({ content: "#drop * { pointer-events: auto !important }" });
  const hit = await page.evaluate(() => {
    const w = document.documentElement.clientWidth - 3;
    const h = innerHeight - 3;
    return [
      [2, 80],
      [w, 80],
      [2, h],
      [w, h],
    ].every(([x, y]) => document.elementFromPoint(x, y)?.closest("#drop .sea"));
  });
  await style.evaluate((el) => (el as Element).remove());
  return hit;
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
});

for (const size of SIZES) {
  for (const [name, text] of Object.entries(TEXTS)) {
    test(`the sentence stays inside the screen: ${name} at ${size.width}x${size.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await open(page);
      if (text) await say(page, text);
      await page.evaluate(() => document.fonts.ready);

      // With motion: pinned, at the end of the run.
      await scrollRun(page, 1);
      await expect.poll(() => outside(page)).toEqual([]);

      // Without motion: the calm band.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator("html")).not.toHaveClass(/(^| )live( |$)/);
      await page.locator("#drop").scrollIntoViewIfNeeded();
      await expect.poll(() => outside(page)).toEqual([]);
    });
  }
}

test("the test builds the markup that Drop builds", async ({ page }) => {
  await open(page);
  const box = page.locator("#drop p.say");
  const server = await box.innerHTML();
  await say(page, (await box.textContent())!);
  const normal = (html: string) => html.replace(/\s*style="[^"]*"/, "");
  expect(normal(await box.innerHTML())).toBe(normal(server));
});

test("a screen reader meets the sentence once", async ({ page }) => {
  await open(page);
  const copies = page.locator("#drop .say");
  await expect(copies).toHaveCount(2);
  await expect(page.locator('#drop .say:not([aria-hidden="true"] *)')).toHaveCount(1);
});

test("at the end of the run the drop covers the screen, and scrolling back brings the dot home", async ({
  page,
}) => {
  await open(page);
  const dot = page.locator(DOT).first();
  await expect(sea(page)).toHaveCSS("visibility", "hidden");

  // Before the pinned part, the drop hangs on the logo and the white copy of the bar draws it.
  await scrollRun(page, -0.1);
  await expect(dot).toHaveCSS("opacity", "0");
  await expect(page.locator(".bar .dip")).toHaveCSS("visibility", "visible");

  await scrollRun(page, 0.3);
  await expectPainted(page);
  await expect(dot).toHaveCSS("opacity", "0");
  expect(await covers(page)).toBe(false);

  await scrollRun(page, 1);
  await expect.poll(() => covers(page)).toBe(true);
  const white = page.locator("#drop .sea .say");
  await expect(white).toHaveCSS("opacity", "1");
  await expect(white).toHaveCSS("color", "rgb(255, 255, 255)");
  // The white sentence lies exactly on the outlined one.
  const box = (selector: string) => page.locator(selector).boundingBox();
  expect(await box("#drop .sea .says")).toEqual(await box("#drop p.say .says"));
  await expect(page.locator(".bar")).toHaveClass(/(^| )clear( |$)/);
  await expect(page.locator(".bar .dip")).toHaveCSS("visibility", "visible");
  await expect(page.locator(".bar .dip")).toHaveCSS("clip-path", /^path\(/);
  await expect(page.locator(".bar .dip .row")).toHaveCSS("visibility", "visible");

  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect(sea(page)).toHaveCSS("visibility", "hidden");
  await expect(dot).toHaveCSS("opacity", "1");
});

test("the drop follows the scroll with a delay", async ({ page }) => {
  await open(page);
  // The halo stands where the drop is. In the fall its place depends on nothing else.
  expect(await moves(page, "#drop .halo", 0.05)).toBeGreaterThan(3);
  expect(await moves(page, "#drop .halo", 0.2)).toBeGreaterThan(3);
});

test("the glow rests while the drop covers the screen", async ({ page }) => {
  await open(page);
  await scrollRun(page, 1);
  await expect.poll(() => covers(page)).toBe(true);
  await expect.poll(() => moves(page, "#glow i", 1)).toBe(1);

  await scrollRun(page, 0.3);
  await expect.poll(() => moves(page, "#glow i", 0.3)).toBeGreaterThan(3);

  // A jump from the covered screen to the end of the page: the drop goes without a last frame.
  await scrollRun(page, 1);
  await expect.poll(() => moves(page, "#glow i", 1)).toBe(1);
  await expect.poll(() => moves(page, "#glow i", 100)).toBeGreaterThan(3);
});

test("paper gets the calm band, also from the middle of the run", async ({ page }) => {
  await open(page);
  await scrollRun(page, 0.5);
  await expectPainted(page);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#drop .pin")).toHaveCSS("position", "relative");
  await expect(sea(page)).toHaveCSS("clip-path", /^ellipse\(/);
  await expect(page.locator("#drop .sea .say")).toHaveCSS("opacity", "1");
  await expect(page.locator(".bar .dip")).toHaveCSS("display", "none");
  // A fixed bar prints on every page, over the text.
  await expect(page.locator(".bar")).toHaveCSS("position", "absolute");
  const height = (selector: string) =>
    page.locator(selector).evaluate((el) => (el as HTMLElement).offsetHeight);
  expect(await height("#drop")).toBe(await height("#drop .pin"));
});

test("leaving the home page without a load throws nothing", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  for (const path of ["/testimonials/new", "/"]) {
    await page.evaluate((path) => {
      // A scroll event in the moment between the removal of the page and the end of its effects.
      const bar = document.querySelector(".bar");
      if (bar)
        new MutationObserver((_, observer) => {
          if (bar.isConnected) return;
          observer.disconnect();
          dispatchEvent(new Event("scroll"));
        }).observe(document.body, { childList: true, subtree: true });
      const next = (window as unknown as { next: { router: { push(to: string): void } } }).next;
      next.router.push(path);
    }, path);
    await expect(page.locator("#hero")).toHaveCount(path === "/" ? 1 : 0);
  }
  expect(errors).toEqual([]);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the bar has its background, so that it reads over the band", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".bar .ground")).toHaveCSS("opacity", "1");
  });
});

test.describe("the first screen", () => {
  test("drifts away with the scroll, and a light runs under the name", async ({ page }) => {
    await open(page);
    const name = page.locator("#hero .hollow");
    const box = (await name.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(name).toHaveAttribute("style", /--x/);

    await page.evaluate(() => scrollTo({ top: 200, behavior: "instant" }));
    await expect(page.locator("#hero .hero-in")).toHaveCSS(
      "transform",
      "matrix(1, 0, 0, 1, 0, 24)",
    );
  });

  test("has the narrow buttons of the mock-up below 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    const button = page.locator("#hero .btn.lg").first();
    await expect(button).toHaveCSS("padding-left", "18px");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(button).toHaveCSS("padding-left", "25px");
  });

  // Hero.test.tsx holds that a long name gets this class and this number.
  test("sizes a long name for the width of the screen", async ({ page }) => {
    await page.goto("/");
    const heading = page.locator("#hero h1");
    await heading.evaluate((el) => {
      el.classList.add("long");
      (el as HTMLElement).style.setProperty("--long", "7");
    });
    const size = () =>
      heading.evaluate((el) => Math.round(parseFloat(getComputedStyle(el).fontSize)));
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(size).toBe(Math.round((116 / 7) * 3.9));
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(size).toBe(Math.round((81 / 7) * 14.4));
  });
});

test("without `live` it is a calm band with readable text", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await page.locator("#drop").scrollIntoViewIfNeeded();
  await expectCalm(page);
});

async function expectCalm(page: Page) {
  await expect(page.locator("#drop .pin")).toHaveCSS("position", "relative");
  await expect(sea(page)).toHaveCSS("visibility", "visible");
  await expect(sea(page)).toHaveCSS("clip-path", /^ellipse\(/);
  await expect(page.locator("#drop .sea .say")).toHaveCSS("opacity", "1");
  await expect(page.locator(DOT).first()).toHaveCSS("opacity", "1");
}

// The wave hangs below the section: what follows leaves room for it, whichever it is.
test("whatever follows the drop stays clear of its wave", async ({ page }) => {
  await open(page);
  const room = () =>
    page.locator("#drop").evaluate((drop) => {
      const skirt = Math.min(Math.max(innerWidth * 0.11, 64), 168);
      const top = drop.nextElementSibling!.getBoundingClientRect().top;
      return top - drop.getBoundingClientRect().bottom - skirt * 0.72;
    });
  expect(await room()).toBeGreaterThan(-1);
  // As with "About" switched off, and then with everything off.
  for (const rest of ["#about", "main > section:not(#hero, #drop)"]) {
    await page.evaluate((all) => document.querySelectorAll(all).forEach((el) => el.remove()), rest);
    expect(await room(), `without ${rest}`).toBeGreaterThan(-1);
  }
});

test.describe("in the middle of section 2", () => {
  test("a reload keeps the place and paints the drop", async ({ page }) => {
    await open(page);
    await scrollRun(page, 0.5);
    await expectPainted(page);
    const y = await page.evaluate(() => scrollY);

    await page.reload();
    await expectPainted(page);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
  });

  test("the back button comes back to a painted drop", async ({ page }) => {
    await open(page);
    await scrollRun(page, 0.5);
    await expectPainted(page);

    await page.goto("/testimonials/new");
    await page.goBack();
    await expectPainted(page);
  });

  test("a new size keeps the drop painted and the sentence inside", async ({ page }) => {
    await open(page);
    await scrollRun(page, 0.75);
    await expectPainted(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await expectPainted(page);
    await expect.poll(() => outside(page)).toEqual([]);
  });

  // The switch "Animations" and the system setting tell the same listeners.
  test("motion off and on again leaves the section in place", async ({ page }) => {
    await open(page);
    await scrollRun(page, 0.5);
    await expectPainted(page);
    const top = () =>
      page.locator("#drop").evaluate((el) => Math.round(el.getBoundingClientRect().top));

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(top).toBe(0);
    await expectCalm(page);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator("#drop .pin")).toHaveCSS("position", "sticky");
    await expect.poll(top).toBe(0);
    await scrollRun(page, 0.5);
    await expectPainted(page);
  });

  // Safari has no scroll anchoring, so the test takes it away from Chrome.
  test("motion off below the section keeps the same content on the screen", async ({ page }) => {
    await open(page);
    await page.addStyleTag({ content: "* { overflow-anchor: none !important }" });
    // The content, not the section: the lift of the next section also goes with motion.
    const next = page.locator("#drop + * .wrap");
    const top = () => next.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    await next.evaluate((el) => {
      const y = el.getBoundingClientRect().top + scrollY + 40;
      scrollTo({ top: y, behavior: "instant" });
    });
    await expect.poll(top).toBe(-40);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("#drop .pin")).toHaveCSS("position", "relative");
    // The lift is a fraction of a pixel, and the page scrolls by whole ones.
    await expect.poll(async () => Math.abs((await top()) + 40)).toBeLessThan(2);
  });
});

test.describe("no page scrolls sideways", () => {
  async function signIn(page: Page, baseURL: string) {
    const secret = process.env.AUTH_SECRET;
    if (!secret) throw new Error("AUTH_SECRET is missing");
    const name = "authjs.session-token";
    const value = await encode({ token: { name: "zz-dummy", sub: "0" }, secret, salt: name });
    await page.context().addCookies([{ name, value, url: baseURL }]);
  }

  /** Nothing is wider than the screen, and the page does not move when asked to. */
  async function expectNoSideways(page: Page) {
    const sideways = () =>
      page.evaluate(() => {
        const root = document.documentElement;
        scrollTo({ left: 9999, top: scrollY, behavior: "instant" });
        return { x: scrollX, wider: root.scrollWidth - root.clientWidth };
      });
    await expect.poll(sideways).toEqual({ x: 0, wider: 0 });
  }

  for (const width of [320, 1440, 3440]) {
    test(`public pages and an open dialog at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/login", "/testimonials/new", "/"]) {
        await page.goto(path);
        await expectNoSideways(page);
      }
      await expect(page.locator("#drop .sea")).toHaveAttribute("style", /visibility/);
      await scrollRun(page, 0.6);
      await expectNoSideways(page);
      await page.getByRole("button", { name: /open menu/i }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoSideways(page);
    });

    test(`admin pages and an open dialog at ${width}`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 800 });
      await signIn(page, baseURL!);
      for (const path of ["/admin", "/admin/settings", "/admin/projects", "/admin/taglines"]) {
        await page.goto(path);
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expectNoSideways(page);
      }
      await page.getByRole("button", { name: /^(add|new)\b/i }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoSideways(page);
    });
  }
});
