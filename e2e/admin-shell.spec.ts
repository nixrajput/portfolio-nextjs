import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { signInAsAdmin } from "./admin-session";

// These tests write. They need a throwaway database, and they remove what they add.
const url = process.env.DATABASE_URL ?? "";
const dummy = /zz_dummy/.test(url);
test.skip(!dummy, "needs a throwaway database (zz_dummy_...)");
// One after the other: some tests lock a table, and all of them share one database.
test.describe.configure({ mode: "default" });

const sql = dummy ? postgres(url, { max: 2, onnotice: () => {} }) : null!;
test.afterAll(async () => {
  if (!dummy) return;
  await sql`delete from faqs where question like 'zz-%'`;
  await sql`delete from testimonials where name like 'zz-%'`;
  await sql.end();
});

test.beforeEach(async ({ context }) => signInAsAdmin(context));

const WIDE = { width: 1440, height: 900 };

/** Opens a page and waits for its scripts: what is typed before them can be mixed up. */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator(".admin .side .pill")).toBeAttached();
}
const sideWidth = (page: Page) =>
  page.locator(".admin .side").evaluate((el) => el.getBoundingClientRect().width);

/**
 * Clicks the fold button, holds the transition and reads the width of the sidebar every 50 ms of
 * it. The clock of the test machine has no part in this.
 */
const sample = (page: Page) =>
  page.evaluate(() => {
    const side = document.querySelector(".admin .side")!;
    document.querySelector<HTMLElement>(".admin .side .fold")!.click();
    void side.getBoundingClientRect();
    const fold = document
      .querySelector(".admin")!
      .getAnimations()
      .find((a) => (a as CSSTransition).transitionProperty === "--side")!;
    fold.pause();
    const time = Number(fold.effect!.getTiming().duration);
    const widths: number[] = [];
    for (let t = 0; t <= 500; t += 50) {
      fold.currentTime = t;
      widths.push(side.getBoundingClientRect().width);
    }
    fold.finish();
    return { time, widths };
  });

test("collapse and expand take the same time and the same curve", async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto("/admin/faqs");
  await expect(page.locator(".admin .side .pill")).toBeAttached();
  await expect.poll(() => sideWidth(page)).toBe(244);
  const shut = await sample(page);
  await expect.poll(() => sideWidth(page)).toBe(70);
  const open = await sample(page);
  await expect.poll(() => sideWidth(page)).toBe(244);
  expect([shut.time, open.time]).toEqual([520, 520]);
  // A curve, not a jump.
  expect(shut.widths.filter((w) => w > 75 && w < 239).length).toBeGreaterThan(3);
  const off = shut.widths.map((w, i) => Math.abs(w + open.widths[i]! - (244 + 70)));
  expect(Math.max(...off), `${shut.widths} / ${open.widths}`).toBeLessThanOrEqual(6);
});

test("a collapsed sidebar stays collapsed, and the keyboard reaches it", async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto("/admin/faqs");
  const fold = page.getByRole("button", { name: "Collapse the menu" });
  await fold.focus();
  await page.keyboard.press("Enter");
  await page.reload();
  expect(await sideWidth(page)).toBe(70);
  await expect(page.getByRole("button", { name: "Expand the menu" })).toBeVisible();
});

test("the page fills the window at 1440, 1920 and 2560 px", async ({ page }) => {
  await page.goto("/admin/faqs");
  for (const width of [1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    const free = await page.evaluate(() => {
      const main = document.querySelector(".admin .page")!;
      const child = main.lastElementChild!.getBoundingClientRect();
      return {
        left: child.left - main.getBoundingClientRect().left,
        right: document.documentElement.clientWidth - child.right,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(free, `${width}`).toEqual({ left: 32, right: 32, over: 0 });
  }
});

/** Top and height of the liquid at rest, from its clip. */
const liquid = (page: Page) =>
  page.locator(".admin .side .pill").evaluate((pill) => {
    const [top, , bottom] = (pill as HTMLElement).style.clipPath
      .replace(/^inset\(/, "")
      .split(" ")
      .map(parseFloat);
    return [Math.round(top!), Math.round(pill.clientHeight - top! - bottom!)];
  });
const place = (page: Page, name: string) =>
  page
    .locator(".admin .side .nav")
    .getByRole("link", { name })
    .evaluate((a) => [(a as HTMLElement).offsetTop, (a as HTMLElement).offsetHeight]);

test("the pill follows the mouse and the focus and flows back", async ({ page, browserName }) => {
  // Safari on macOS steps over links with Tab alone.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.setViewportSize(WIDE);
  // The liquid moves at most 50 ms per frame. A busy machine draws too few frames for it to
  // arrive in time, so the test gives the page its frames.
  await page.clock.install();
  const flow = () => page.clock.runFor(2000);
  await visit(page, "/admin/faqs");
  const home = await place(page, "FAQs");
  await expect.poll(() => liquid(page)).toEqual(home);
  const links = page.locator(".admin .side .nav");
  await links.getByRole("link", { name: "Skills" }).hover();
  await flow();
  await expect.poll(async () => liquid(page)).toEqual(await place(page, "Skills"));
  await page.mouse.move(700, 500);
  await flow();
  await expect.poll(() => liquid(page)).toEqual(home);
  await links.getByRole("link", { name: "Skills" }).focus();
  await page.keyboard.press(tab);
  await flow();
  await expect.poll(async () => liquid(page)).toEqual(await place(page, "Services"));
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press(`Shift+${tab}`);
  await flow();
  await expect.poll(async () => liquid(page)).toEqual(await place(page, "Experiences"));
  await page.getByRole("heading", { level: 1 }).click();
  await flow();
  await expect.poll(() => liquid(page)).toEqual(home);
});

test("the words on the liquid are white in both themes", async ({ page }) => {
  await page.setViewportSize(WIDE);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await visit(page, "/admin/faqs");
    const colours = await page
      .locator(".admin .side .pill .opt")
      .evaluateAll((all) =>
        all.flatMap((o) =>
          [o, ...o.querySelectorAll(".i")].map((el) => getComputedStyle(el).color),
        ),
      );
    expect(new Set(colours), colorScheme).toEqual(new Set(["rgb(255, 255, 255)"]));
  }
});

for (const how of ["the system asks for less motion", "Animations is off"])
  test(`nothing moves when ${how}`, async ({ page, context }) => {
    if (how.startsWith("the system")) await page.emulateMedia({ reducedMotion: "reduce" });
    else await page.addInitScript(() => localStorage.setItem("motion", "off"));
    const moving = () => page.evaluate(() => document.getAnimations().length);
    await page.setViewportSize(WIDE);
    await visit(page, "/admin/faqs");
    // It jumps, so no waiting here.
    await page.locator(".admin .side .nav").getByRole("link", { name: "Skills" }).hover();
    expect(await liquid(page)).toEqual(await place(page, "Skills"));
    await page.getByRole("button", { name: "Collapse the menu" }).click();
    expect(await sideWidth(page)).toBe(70);
    await page.getByRole("button", { name: "Add new" }).focus();
    expect(await moving()).toBe(0);
    await context.clearCookies();
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Login with GitHub" })).toBeVisible();
    expect(await moving()).toBe(0);
  });

test("on a phone: three places and a menu with all of them", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/faqs");
  await expect(page.locator(".admin .side")).toBeHidden();
  const menu = page.getByRole("button", { name: "Menu" });
  await expect(menu).toHaveAttribute("aria-current", "true");
  await menu.click();
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet.getByRole("link")).toHaveCount(13);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await sheet.getByRole("link", { name: "Skills" }).click();
  await expect(page).toHaveURL(/\/admin\/skills$/);
  await expect(sheet).toBeHidden();
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over).toBe(0);
});

test("grey shapes stand in the form of the page while it loads", async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto("/admin/skills");
  const lock = await sql.reserve();
  await lock`begin`;
  await lock`lock table faqs in access exclusive mode`;
  try {
    await page.locator(".admin .side").getByRole("link", { name: "FAQs" }).click();
    await expect(page.locator(".admin .bones")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "FAQs" })).toBeVisible();
    await expect(page.locator(".admin .flood")).toHaveCount(0);
  } finally {
    await lock`rollback`;
    lock.release();
  }
  await expect(page.locator(".admin .bones")).toHaveCount(0);
});

const welcome = { name: "admin_welcome", value: "1", domain: "localhost", path: "/" };
const names = async (page: Page) => (await page.context().cookies()).map((c) => c.name);

test("the liquid rises on a slow first load after the login, and runs off", async ({
  page,
  context,
}) => {
  await context.addCookies([welcome]);
  const lock = await sql.reserve();
  await lock`begin`;
  await lock`lock table skills in access exclusive mode`;
  try {
    await page.goto("/admin", { waitUntil: "commit" });
    await expect(page.locator(".admin .flood")).toBeVisible();
    // It stays past the 400 ms, until the page is there.
    await page.waitForTimeout(600);
  } finally {
    await lock`rollback`;
    lock.release();
  }
  await expect(page.locator(".admin .flood.off")).toBeAttached();
  await expect(page.locator(".admin .flood")).toBeHidden();
  await expect.poll(() => names(page)).not.toContain("admin_welcome");
});

test("a fast first load shows no liquid", async ({ page, context }) => {
  await context.addCookies([welcome]);
  await page.goto("/admin");
  await expect.poll(() => names(page)).not.toContain("admin_welcome");
  await expect(page.locator(".admin .flood")).toHaveCount(0);
});

test("the login page has one main and one heading, and a refused login says so", async ({
  page,
  context,
}) => {
  await context.clearCookies();
  await page.goto("/login");
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back");
  await expect(page.getByRole("button", { name: "Login with GitHub" })).toBeVisible();
  await page.goto("/login?error=AccessDenied");
  await expect(page.getByRole("alert").filter({ hasText: "log you in" })).toBeVisible();
});

test("a visitor without a session gets no admin page", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/admin/testimonials");
  await expect(page).toHaveURL(/\/login$/);
});

// One list, the profile and a testimonial on the real server: nothing that was typed gets lost.
test.describe("saving", () => {
  const note = (page: Page) => page.locator(".note[role=alert]");
  const toast = (page: Page) => page.locator("#toasts");
  const rows = (question: string) => sql`select * from faqs where question = ${question}`;

  /** A new question in the database, and its Edit dialog with a changed answer. */
  async function editing(page: Page, question: string) {
    await sql`insert into faqs (question, answer, "order") values (${question}, 'first', 90)`;
    await visit(page, "/admin/faqs");
    await page
      .getByRole("listitem")
      .filter({ hasText: question })
      .getByRole("button", {
        name: "Edit",
      })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Answer").fill("typed text");
    return dialog;
  }
  const save = (page: Page) => page.getByRole("button", { name: "Save changes" }).click();

  test("add, change, delete and undo", async ({ page }) => {
    await visit(page, "/admin/faqs");
    await page.getByRole("button", { name: "Add new" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Question").fill("zz-add");
    await dialog.getByLabel("Answer").fill("one");
    await dialog.getByLabel("Order").fill("77");
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();
    await expect(toast(page)).toContainText("Added");

    const row = page.getByRole("listitem").filter({ hasText: "zz-add" });
    await row.getByRole("button", { name: "Edit" }).click();
    await dialog.getByLabel("Answer").fill("two");
    await save(page);
    await expect(dialog).toBeHidden();
    await expect(toast(page)).toContainText("Changes saved");
    const [before] = await rows("zz-add");

    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(row).toHaveCount(0);
    await expect(toast(page)).toContainText("Deleted");
    expect(await rows("zz-add")).toHaveLength(0);

    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(row).toHaveCount(1);
    // The same id, the same place, every column.
    expect((await rows("zz-add"))[0]).toEqual(before);
  });

  test("a record that is gone keeps the typed text", async ({ page }) => {
    const dialog = await editing(page, "zz-gone");
    await sql`delete from faqs where question = 'zz-gone'`;
    await save(page);
    await expect(note(page)).toContainText("This entry no longer exists.");
    await expect(dialog.getByLabel("Answer")).toHaveValue("typed text");
  });

  test("signed out while saving keeps the text, and the save works after a login", async ({
    page,
    context,
  }) => {
    const dialog = await editing(page, "zz-out");
    await context.clearCookies();
    await save(page);
    await expect(note(page)).toContainText("You are signed out.");
    await expect(dialog.getByLabel("Answer")).toHaveValue("typed text");
    expect((await rows("zz-out"))[0]!.answer).toBe("first");

    const [tab] = await Promise.all([
      context.waitForEvent("page"),
      dialog.getByRole("link", { name: "Login with GitHub" }).click(),
    ]);
    await expect(tab).toHaveURL(/\/login$/);
    await signInAsAdmin(context);
    await tab.close();
    await save(page);
    await expect(dialog).toBeHidden();
    expect((await rows("zz-out"))[0]!.answer).toBe("typed text");
  });

  test("offline keeps the text", async ({ page, context }) => {
    const dialog = await editing(page, "zz-offline");
    await context.setOffline(true);
    await save(page);
    await expect(note(page)).toContainText("You are offline.");
    await expect(dialog.getByLabel("Answer")).toHaveValue("typed text");
    await context.setOffline(false);
    await save(page);
    await expect(dialog).toBeHidden();
  });

  test("a delete of a record that is gone says so", async ({ page }) => {
    await sql`insert into faqs (question, answer, "order") values ('zz-twice', 'a', 91)`;
    await visit(page, "/admin/faqs");
    const row = page.getByRole("listitem").filter({ hasText: "zz-twice" });
    await row.getByRole("button", { name: "Delete" }).click();
    await sql`delete from faqs where question = 'zz-twice'`;
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(note(page)).toContainText("This entry no longer exists.");
    await expect(row).toHaveCount(0);
  });

  test("the profile keeps the text through offline and signed out", async ({ page, context }) => {
    const [was] = await sql`select bio from profile limit 1`;
    await visit(page, "/admin/profile");
    const bio = page.getByLabel("Bio");
    await bio.fill("zz typed bio");
    await context.setOffline(true);
    await save(page);
    await expect(note(page)).toContainText("You are offline.");
    await expect(bio).toHaveValue("zz typed bio");
    await context.setOffline(false);
    await context.clearCookies();
    await save(page);
    await expect(note(page)).toContainText("You are signed out.");
    await expect(bio).toHaveValue("zz typed bio");
    expect((await sql`select bio from profile limit 1`)[0]!.bio).toBe(was!.bio);
    await signInAsAdmin(context);
    await save(page);
    await expect(toast(page)).toContainText("Changes saved");
    await expect(note(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await expect(bio).toHaveValue("zz typed bio");
    await sql`update profile set bio = ${was!.bio}`;
  });

  const addVoice = (name: string) => sql`
    insert into testimonials (name, relationship, content, status)
    values (${name}, 'Colleague', 'A dummy text.', 'approved')`;
  async function view(page: Page, name: string) {
    const row = page.getByRole("listitem").filter({ hasText: name });
    await row.getByRole("button", { name: "View" }).click();
    return page.getByRole("dialog");
  }

  test("a testimonial: feature, delete and undo", async ({ page }) => {
    await addVoice("zz-voice");
    const read = () => sql`select * from testimonials where name = 'zz-voice'`;
    const act = async (name: string) => {
      await (await view(page, "zz-voice")).getByRole("button", { name, exact: true }).click();
      await page.getByRole("alertdialog").getByRole("button", { name, exact: true }).click();
    };
    await visit(page, "/admin/testimonials");
    await act("Feature");
    await expect(toast(page)).toContainText("Shown first");
    const [before] = await read();
    expect(before!.featured).toBe(true);

    await act("Delete");
    await expect(page.getByText("zz-voice")).toHaveCount(0);
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("zz-voice")).toBeVisible();
    expect((await read())[0]).toEqual(before);
  });

  test("a decision about a testimonial that is gone says so", async ({ page }) => {
    await addVoice("zz-lost");
    await visit(page, "/admin/testimonials");
    const dialog = await view(page, "zz-lost");
    await dialog.getByRole("button", { name: "Reject", exact: true }).click();
    await sql`delete from testimonials where name = 'zz-lost'`;
    await page.getByRole("alertdialog").getByRole("button", { name: "Reject" }).click();
    await expect(note(page)).toContainText("This entry no longer exists.");
    await expect(page.getByText("zz-lost")).toHaveCount(0);
  });

  test("the sidebar counts the testimonials that wait", async ({ page }) => {
    const count = async () =>
      (await sql`select count(*)::int as n from testimonials where status = 'pending'`)[0]!.n;
    await page.setViewportSize(WIDE);
    await page.goto("/admin");
    await expect(page.locator(".admin .side .nav > .opt .due")).toContainText(`${await count()}`);
  });
});
