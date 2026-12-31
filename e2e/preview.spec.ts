import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Frame, type Page } from "@playwright/test";
import { signInAsAdmin } from "./admin-session";

const PROFILE = {
  name: "Grace Hopper",
  heroTagline: "Now in the frame",
  roles: ["Admiral"],
  bio: "A new bio.",
  avatarUrl: null,
};

/** The preview in a frame of an admin page, as SiteFrame puts it there. */
async function openFrame(page: Page): Promise<Frame> {
  await signInAsAdmin(page.context());
  await page.goto("/admin");
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const frame = document.createElement("iframe");
        frame.id = "site";
        frame.src = "/preview";
        frame.style.cssText = "display:block;width:1440px;height:900px;border:0;margin-top:900px";
        addEventListener("message", (e) => {
          if (e.source === frame.contentWindow && e.data === "preview-ready") done();
        });
        document.body.append(frame);
      }),
  );
  return page.frames().find((f) => new URL(f.url()).pathname === "/preview")!;
}

const send = (page: Page, message: unknown) =>
  page.evaluate(
    (m) =>
      document.querySelector<HTMLIFrameElement>("#site")!.contentWindow!.postMessage(m, origin),
    message,
  );

/** Longer than a message needs. For checks that nothing happens. */
const settle = (page: Page) => page.waitForTimeout(400);

test("without a session /preview goes to the login and tells nothing", async ({ request }) => {
  const page = await request.get("/preview", { maxRedirects: 0 });
  expect(page.status()).toBe(307);
  expect(page.headers().location).toBe("/login");
  expect(page.headers()["cache-control"]).toContain("no-store");
  // What the router of Next.js asks for.
  const parts = await request.get("/preview", { headers: { RSC: "1" } });
  expect(await parts.text()).toContain("NEXT_REDIRECT");
  for (const answer of [page, parts])
    expect(await answer.text()).not.toMatch(/id="hero"|heroTagline|experiences/);
  const forged = await request.get("/preview", {
    maxRedirects: 0,
    headers: { cookie: "authjs.session-token=eyJhbGciOiJub25lIn0.e30." },
  });
  expect(forged.status()).toBe(307);
});

test("only /preview can be framed, and only by this site", async ({ context, baseURL }) => {
  await signInAsAdmin(context);
  const get = async (path: string) => {
    const answer = await context.request.get(baseURL + path, { maxRedirects: 0 });
    return { status: answer.status(), headers: answer.headers(), body: await answer.text() };
  };
  for (const path of [
    "/",
    "/?preview",
    "/login",
    "/testimonials/new",
    "/admin",
    "/admin/settings",
    "/preview/x",
    "/previews",
    "/api/preview",
  ]) {
    const { headers } = await get(path);
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-robots-tag"] ?? "", path).not.toContain("noindex");
  }
  for (const path of ["/preview", "/preview?a=1", "/preview?at=//evil.test"]) {
    const { status, headers } = await get(path);
    expect(status, path).toBe(200);
    expect(headers["x-frame-options"], path).toBe("SAMEORIGIN");
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'self'");
    expect(headers["x-robots-tag"], path).toContain("noindex");
    expect(headers["cache-control"], path).toContain("no-store");
    expect(headers["cache-control"], path).toContain("private");
  }
  // Other spellings show no page.
  for (const path of ["/preview/", "//preview", "/PREVIEW", "/Preview", "/%70review/"]) {
    const { status, body } = await get(path);
    expect(status, path).not.toBe(200);
    expect(body, path).not.toContain('id="hero"');
  }
  expect((await get("/")).headers["content-security-policy"]).not.toContain("frame-src 'self'");
  expect((await get("/admin")).headers["content-security-policy"]).toContain("frame-src 'self'");
});

test("it is the home page, word for word", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signInAsAdmin(page.context());
  const read = async (path: string) => {
    await page.goto(path);
    await expect(page.locator("#contact")).toBeAttached();
    return page.evaluate(() => {
      // The sentence of section 2 can be another one on each load.
      document.querySelectorAll("#drop, .motto, .skip, .up").forEach((el) => el.remove());
      // The liquid mark adds a copy of the choices, some time after the page is there.
      document.querySelectorAll("main .pill").forEach((el) => el.remove());
      // "Show all" or "Show fewer": the script folds the list, also some time later.
      document.querySelector("#projects .more button")?.remove();
      return document.querySelector("main")!.textContent;
    });
  };
  const site = await read("/");
  expect(site!.length).toBeGreaterThan(1000);
  expect(await read("/preview")).toBe(site);
});

test("nothing in the frame can be clicked or focused, and no dialog opens", async ({ page }) => {
  const frame = await openFrame(page);
  await expect(frame.locator("a.up")).toBeHidden();
  await expect(frame.locator("a.skip")).toBeHidden();
  const state = await frame.evaluate(() => {
    const all = Array.from(
      document.querySelectorAll<HTMLElement>("a, button, input, textarea, select, [tabindex]"),
    );
    const taken = all.filter((el) => {
      el.focus();
      return document.activeElement === el;
    });
    return {
      all: all.length,
      taken: taken.map((el) => el.outerHTML.slice(0, 200)),
    };
  });
  expect(state.all).toBeGreaterThan(20);
  expect(state).toMatchObject({ taken: [] });

  await send(page, { at: "testimonials" });
  await settle(page);
  const box = await page.locator("#site").boundingBox();
  await page.mouse.wheel(0, box!.y);
  for (const x of [200, 500, 720, 1000])
    for (const y of [150, 350, 550]) await page.mouse.click(x, y);
  await page.keyboard.press("Tab");
  expect(await frame.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await frame.evaluate(() => location.pathname + location.hash)).toBe("/preview");
  // The menu is always in the page.
  await expect(frame.locator("[role=dialog]:visible")).toHaveCount(0);
});

test("the wheel over the frame scrolls the admin page, not the preview", async ({ page }) => {
  const frame = await openFrame(page);
  await send(page, { at: "projects" });
  const top = () =>
    frame.evaluate(() =>
      Math.round(document.getElementById("projects")!.getBoundingClientRect().top),
    );
  await expect.poll(top).toBeLessThan(200);
  await page.evaluate(() => {
    document.body.style.paddingBottom = "900px";
    document.querySelector("#site")!.scrollIntoView({ behavior: "instant" });
  });
  await settle(page);
  const [before, outer] = [await top(), await page.evaluate(() => scrollY)];
  await page.mouse.move(400, 300);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(outer + 300);
  expect(await top()).toBe(before);
  await send(page, { at: "drop" });
  await expect.poll(top).toBeGreaterThan(900);
});

test("a draft shows, and html in it is text", async ({ page }) => {
  const frame = await openFrame(page);
  const html = '<img src=x onerror="window.hit=1"><script>window.hit=1</script>';
  await send(page, {
    tagline: html.slice(0, 60),
    profile: {
      ...PROFILE,
      name: html,
      heroTagline: html,
      roles: [html],
      bio: `${html}\n\n${html}`,
    },
    socials: [
      { platform: html.slice(0, 40), url: 'https://x.com/"><img src=x onerror=window.hit=1>' },
    ],
  });
  await expect(frame.locator("#hero .chip")).toHaveText(html);
  await settle(page);
  expect(await frame.evaluate(() => (window as { hit?: number }).hit)).toBeUndefined();
  await expect(frame.locator('img[src="x"]')).toHaveCount(0);

  await send(page, { profile: PROFILE, tagline: "" });
  await expect(frame.locator("h1")).toHaveText("Grace Hopper");
  await expect(frame.locator("#about .bio")).toHaveText("A new bio.");
  await expect(frame.locator("#drop, .motto")).toHaveCount(0);
  await expect(frame.locator("#contact .social a").first()).not.toHaveAttribute("href", /onerror/);
});

test("a message from another sender or with a wrong shape changes nothing", async ({ page }) => {
  const frame = await openFrame(page);
  await send(page, { profile: PROFILE });
  await expect(frame.locator("h1")).toHaveText("Grace Hopper");

  const bad = { ...PROFILE, name: "Not me" };
  for (const message of [
    null,
    "text",
    { profile: { name: "Not me" } },
    { profile: bad, more: 1 },
    { profile: bad, look: { dark: true, palette: "neon" } },
    { profile: bad, socials: [{ platform: "x", url: "javascript:window.hit=1" }] },
    { profile: { ...bad, bio: "x".repeat(200_000) } },
    { profile: { ...bad, avatarUrl: "https://evil.test/a.png" } },
  ])
    await send(page, message);
  // The right shape, but from the frame itself, from a sibling frame, and with a foreign origin.
  await frame.evaluate((m) => window.postMessage(m, origin), { profile: bad });
  await page.evaluate(
    (m) => {
      const site = document.querySelector<HTMLIFrameElement>("#site")!.contentWindow!;
      const other = document.createElement("iframe");
      document.body.append(other);
      // The sender is the window that the script belongs to.
      const script = other.contentDocument!.createElement("script");
      script.textContent = "send = (site, m) => site.postMessage(m, '*')";
      other.contentDocument!.body.append(script);
      (other.contentWindow as unknown as { send(site: Window, m: unknown): void }).send(site, m);
    },
    { profile: bad },
  );
  await frame.evaluate(
    (m) =>
      dispatchEvent(
        new MessageEvent("message", { data: m, origin: "https://evil.test", source: parent }),
      ),
    { profile: bad },
  );
  await settle(page);
  await expect(frame.locator("h1")).toHaveText("Grace Hopper");
  expect(await frame.evaluate(() => (window as { hit?: number }).hit)).toBeUndefined();
});

test("a page of another origin can neither frame it nor talk to it", async ({ page, baseURL }) => {
  await signInAsAdmin(page.context());
  const loaded: string[] = [];
  page.context().on("request", (r) => r.url().includes("/_next/") && loaded.push(r.url()));
  // 127.0.0.1 is another origin than localhost.
  const server = createServer((_, answer) => {
    answer.setHeader("content-type", "text/html");
    answer.end(`<iframe src="${baseURL}/preview"></iframe><button>open</button><script>
      document.querySelector("button").onclick = () => { window.opened = open("${baseURL}/preview") };
      window.heard = [];
      addEventListener("message", (e) => heard.push(e.data));
    </script>`);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    await settle(page);
    // A refused page loads nothing of its own.
    expect(loaded).toEqual([]);

    const [popup] = await Promise.all([page.waitForEvent("popup"), page.click("button")]);
    await expect(popup.locator("h1")).toHaveText(/\S/);
    expect(loaded.length).toBeGreaterThan(5);
    const name = await popup.locator("h1").textContent();
    await popup.waitForLoadState("networkidle");
    await page.evaluate(
      (m) => {
        const { opened } = window as unknown as { opened: Window };
        for (let i = 0; i < 20; i++) opened.postMessage(m, "*");
      },
      { profile: PROFILE },
    );
    await settle(popup);
    expect(await popup.locator("h1").textContent()).toBe(name);
    expect(await page.evaluate(() => (window as unknown as { heard: unknown[] }).heard)).toEqual(
      [],
    );
  } finally {
    server.close();
  }
});

test("a hidden section comes with its content, and the numbers follow", async ({ page }) => {
  const frame = await openFrame(page);
  const ids = ["skills", "projects", "services", "faq"];
  await send(page, { visible: Object.fromEntries(ids.map((id) => [id, false])) });
  for (const id of ids) await expect(frame.locator(`#${id}`)).toHaveCount(0);
  await expect(frame.locator("#experience .label b")).toHaveText("03");
  await expect(frame.locator('#site-menu a[href="#skills"]')).toHaveCount(0);
  await send(page, { visible: { faq: false }, at: "faq" });
  await expect(frame.locator("#skills")).toBeAttached();
  await expect(frame.locator("#experience .label b")).toHaveText("04");
});

test("at: scrolls inside the frame and never moves the admin page", async ({ page }) => {
  const frame = await openFrame(page);
  const top = (selector: string) =>
    frame.locator(selector).evaluate((el) => {
      const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      return Math.abs(Math.round(el.getBoundingClientRect().top - margin));
    });
  for (const at of ["projects", "about", "services", "hero"]) {
    await send(page, { at });
    await expect.poll(() => top(`#${at}`), at).toBeLessThanOrEqual(2);
  }
  // At the end of section 2 the drop covers the screen.
  await send(page, { at: "drop" });
  await expect
    .poll(() =>
      frame.locator("#drop").evaluate((el) => el.getBoundingClientRect().bottom - innerHeight),
    )
    .toBeLessThan(3);
  // A hidden section: the last one before it that shows.
  await send(page, { at: "projects", visible: { projects: false, experience: false } });
  await expect.poll(() => top("#skills")).toBeLessThanOrEqual(2);
  // Switched on again, its content loads after the message.
  await send(page, { at: "projects" });
  await expect.poll(() => top("#projects")).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
});

test("a change of the system setting for motion does not move the admin page", async ({ page }) => {
  const frame = await openFrame(page);
  await send(page, { at: "drop" });
  await expect.poll(() => frame.evaluate(() => scrollY)).toBeGreaterThan(500);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(frame.locator("html")).not.toHaveClass(/live/);
  await settle(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("look: changes the frame, and neither the admin page nor what is saved", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const frame = await openFrame(page);
  const look = () => ({
    class: document.documentElement.classList.contains("dark"),
    palette: document.documentElement.dataset.palette,
  });
  const store = () => page.evaluate(() => JSON.stringify({ ...localStorage }));
  const before = [await page.evaluate(look), await store()];

  await send(page, { look: { dark: true, palette: "ember" } });
  await expect.poll(() => frame.evaluate(look)).toEqual({ class: true, palette: "ember" });
  // Another tab changes the saved look. The draft wins.
  await page.evaluate(() => {
    localStorage.setItem("theme", "light");
    localStorage.setItem("palette", "verdant");
  });
  await settle(page);
  expect(await frame.evaluate(look)).toEqual({ class: true, palette: "ember" });
  await page.evaluate(() => {
    localStorage.removeItem("theme");
    localStorage.removeItem("palette");
  });
  await settle(page);
  await send(page, { look: { dark: true, palette: "iris" } });
  await expect.poll(() => frame.evaluate(look)).toEqual({ class: true, palette: undefined });
  expect(await page.evaluate(look)).toEqual(before[0]);

  // Without a look the frame follows what is saved, as the site does.
  await send(page, {});
  await expect.poll(() => frame.evaluate(look)).toEqual({ class: false, palette: undefined });
});

test("the frame keeps no place of a visitor", async ({ page }) => {
  const frame = await openFrame(page);
  await send(page, { at: "projects" });
  await settle(page);
  await frame.evaluate(() => location.reload());
  await settle(page);
  const keys = await page.evaluate(() => Object.keys(sessionStorage));
  expect(keys.filter((key) => /^(projects-list|voices-left)/.test(key))).toEqual([]);
});

test("the preview asks for no analytics, and the site still does", async ({ page }) => {
  const asked: string[] = [];
  const ANALYTICS = /_vercel\/(insights|speed-insights)|va\.vercel-scripts|googletagmanager/;
  await page.route(ANALYTICS, (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  await openFrame(page);
  const admin = asked.length;
  expect(admin).toBeGreaterThan(0);
  asked.length = 0;

  await page.goto("/preview", { waitUntil: "load" });
  await expect(page.locator("#contact")).toBeAttached();
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => "dataLayer" in window)).toBe(false);

  await page.goto("/", { waitUntil: "load" });
  await expect.poll(() => asked.filter((url) => ANALYTICS.test(url)).length).toBeGreaterThan(0);
});

test("10,000 messages at once leave the last one, and the page lives", async ({ page }) => {
  const frame = await openFrame(page);
  const took = await page.evaluate(async (profile) => {
    const site = document.querySelector<HTMLIFrameElement>("#site")!.contentWindow!;
    const start = performance.now();
    for (let i = 0; i < 10_000; i++)
      site.postMessage({ profile: { ...profile, name: `Name ${i}` } }, origin);
    return performance.now() - start;
  }, PROFILE);
  await expect(frame.locator("h1")).toHaveText("Name 9999", { timeout: 15_000 });
  test.info().annotations.push({ type: "sent in ms", description: String(Math.round(took)) });
});

test("when the session ends, the open frame stays and a new one shows nothing", async ({
  page,
}) => {
  const frame = await openFrame(page);
  await page.context().clearCookies();
  await send(page, { profile: PROFILE });
  await expect(frame.locator("h1")).toHaveText("Grace Hopper");
  await page.evaluate(() => {
    document.querySelector<HTMLIFrameElement>("#site")!.src = "/preview?again";
  });
  await page.waitForTimeout(1000);
  const hero = await page.evaluate(() => {
    const site = document.querySelector<HTMLIFrameElement>("#site")!;
    try {
      return !!site.contentDocument?.querySelector("#hero, form");
    } catch {
      return false;
    }
  });
  expect(hero).toBe(false);
});
