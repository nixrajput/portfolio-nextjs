import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import postgres from "postgres";
import { awake, signInAsAdmin } from "./admin-session";

// These tests write. They need a throwaway database, and they put the profile back.
const url = process.env.DATABASE_URL ?? "";
const dummy = /zz_dummy/.test(url);
test.skip(!dummy, "needs a throwaway database (zz_dummy_...)");
// One after the other: they share the one row of the profile.
test.describe.configure({ mode: "default" });

const sql = dummy ? postgres(url, { max: 2, onnotice: () => {} }) : null!;
const row = async () => (await sql`select * from profile limit 1`)[0]!;
let before: Awaited<ReturnType<typeof row>>;

test.beforeEach(async ({ context, page }) => {
  before = await row();
  await signInAsAdmin(context);
  await page.setViewportSize({ width: 1440, height: 900 });
});
test.afterEach(async () => {
  const { id, name, bio, roles, hero_tagline, avatar_url, section_visibility } = before;
  await sql`update profile set name = ${name}, bio = ${bio}, roles = ${sql.json(roles)},
    hero_tagline = ${hero_tagline}, avatar_url = ${avatar_url},
    section_visibility = ${sql.json(section_visibility)} where id = ${id}`;
});
test.afterAll(async () => {
  if (dummy) await sql.end();
});

/** Opens a page and waits for its scripts and for the preview. */
async function visit(page: Page, path: string, { frame = true } = {}): Promise<FrameLocator> {
  await page.goto(path);
  await awake(page);
  if (frame) {
    // Made by React, so the fields listen when it is there.
    await expect(page.locator(".site-frame iframe")).toBeAttached();
    await expect(page.locator(".site-frame p")).toHaveCount(0);
  }
  return page.frameLocator(".site-frame iframe");
}
const save = (page: Page) => page.locator(".savebar .primary").click();
const state = (page: Page) => page.locator(".savebar .state");
/** The place of a section in the frame, in px from its top. */
const top = (site: FrameLocator, id: string) =>
  site.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top));

test("typing changes the frame, and the admin page does not scroll", async ({ page }) => {
  const site = await visit(page, "/admin/profile");
  const scroll = () => page.evaluate(() => scrollY);
  await page.getByLabel("Name", { exact: true }).fill("Grace Hopper");
  await expect(site.locator("h1")).toHaveText("Grace Hopper");
  await page.getByLabel("Bio").focus();
  const at = await scroll();
  await page.getByLabel("Bio").pressSequentially("zz ");
  await expect(site.locator("#about .bio")).toContainText("zz ");
  await expect.poll(() => top(site, "about")).toBeLessThan(300);
  expect(await scroll()).toBe(at);
  expect((await row()).name).toBe(before.name);
});

test("a save keeps the text through offline and signed out", async ({ page, context }) => {
  await visit(page, "/admin/profile");
  const bio = page.getByLabel("Bio");
  await bio.fill("zz typed bio");
  await context.setOffline(true);
  await save(page);
  await expect(state(page)).toContainText("You are offline.");
  await expect(bio).toHaveValue("zz typed bio");
  await context.setOffline(false);
  await context.clearCookies();
  await save(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Not now" }).click();
  await expect(state(page)).toContainText("You are signed out.");
  await expect(bio).toHaveValue("zz typed bio");
  expect((await row()).bio).toBe(before.bio);
  await signInAsAdmin(context);
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  await expect(bio).toHaveValue("zz typed bio");
  expect((await row()).bio).toBe("zz typed bio");
});

test("the portrait saves at once, and Save never puts an older value back", async ({ page }) => {
  const NEW = "https://nixrajput.com/images/nikhil.png";
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/admin/upload", async (route) => {
    await held;
    await route.fulfill({ status: 201, json: { url: NEW } });
  });
  await visit(page, "/admin/profile");
  await page.getByLabel("Name", { exact: true }).fill("zz Save");
  await page
    .getByLabel("Choose a portrait")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await expect(page.getByRole("button", { name: "Uploading" })).toBeVisible();
  // Another tab hides a section meanwhile.
  await sql`update profile set section_visibility = '{"faq": false}'`;
  // Save in the middle of the upload.
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  expect((await row()).avatar_url).toBe(before.avatar_url);
  answer();
  await expect(page.locator("#toasts")).toContainText("Portrait saved");
  expect((await row()).avatar_url).toBe(NEW);

  await page.getByLabel("Name", { exact: true }).fill("zz Save again");
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  expect(await row()).toMatchObject({
    name: "zz Save again",
    avatar_url: NEW,
    section_visibility: { faq: false },
  });
});

test("leaving during an upload of the portrait never loses it in silence", async ({ page }) => {
  let end: (status: number) => void = () => {};
  const holdUpload = async () => {
    const held = new Promise<number>((resolve) => (end = resolve));
    await page.route("**/api/admin/upload", async (route) => {
      const status = await held;
      const url = "https://nixrajput.com/images/nikhil.png";
      await route.fulfill({ status, json: { url } }).catch(() => {});
    });
  };
  const choose = () =>
    page
      .getByLabel("Choose a portrait")
      .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from("x") });

  await holdUpload();
  await visit(page, "/admin/profile");
  await choose();
  await expect(page.getByRole("button", { name: "Uploading" })).toBeVisible();
  await expect(page.locator(".portrait").getByRole("button", { name: "Remove" })).toHaveCount(0);
  // Closing or loading the page anew would stop the upload, so the browser asks.
  let asked = "";
  page.once("dialog", (d) => {
    asked = d.type();
    void d.dismiss();
  });
  await page.locator(".portrait h2").click();
  await page.evaluate(() => location.reload()).catch(() => {});
  await expect.poll(() => asked).toBe("beforeunload");

  // Another page of the panel does not stop it. A failure is told there.
  await page.locator('.side a[href="/admin/faqs"]').click();
  await expect(page).toHaveURL("/admin/faqs");
  end(500);
  await expect(page.locator("#toasts")).toContainText("We couldn't save your portrait");
  expect((await row()).avatar_url).toBe(before.avatar_url);
});

test("an older upload never replaces a newer portrait", async ({ page }) => {
  const url = (name: string) => `https://nixrajput.com/images/zz-${name}.png`;
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  let sent = 0;
  await page.route("**/api/admin/upload", async (route) => {
    const older = ++sent === 1;
    if (older) await held;
    await route.fulfill({ status: 201, json: { url: url(older ? "older" : "newer") } });
  });
  const choose = () =>
    page
      .getByLabel("Choose a portrait")
      .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await visit(page, "/admin/profile");
  await choose();
  await expect(page.getByRole("button", { name: "Uploading" })).toBeVisible();
  await page.locator('.side a[href="/admin/faqs"]').click();
  await expect(page).toHaveURL("/admin/faqs");
  await page.locator('.side a[href="/admin/profile"]').click();
  await choose();
  await expect(page.locator("#toasts")).toContainText("Portrait saved");
  const answered = page.waitForResponse("**/api/admin/upload");
  arrive();
  await answered;
  // A save after it, so that a late write would be there too.
  await page.getByLabel("Name", { exact: true }).fill("zz later");
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  expect((await row()).avatar_url).toBe(url("newer"));
});

test("back and forward keep the typed profile until it is saved or discarded", async ({ page }) => {
  await visit(page, "/admin", { frame: false });
  await page.locator('.side a[href="/admin/profile"]').click();
  const bio = page.getByLabel("Bio");
  await bio.fill("zz a bio that took an hour");
  await page.goBack();
  await expect(page).toHaveURL("/admin");
  await page.goForward();
  await expect(bio).toHaveValue("zz a bio that took an hour");
  await expect(state(page)).toContainText("Unsaved changes");
  await expect(page.frameLocator(".site-frame iframe").locator("#about .bio")).toContainText(
    "zz a bio that took an hour",
  );
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(bio).toHaveValue(before.bio);
  await page.goBack();
  await expect(page).toHaveURL("/admin");
  await page.goForward();
  await expect(bio).toHaveValue(before.bio);
  await expect(page.locator(".savebar")).toHaveCount(0);
});

test("back and forward while the profile saves: the form waits, and newer text stays", async ({
  page,
}) => {
  await visit(page, "/admin", { frame: false });
  await page.locator('.side a[href="/admin/profile"]').click();
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route("**/admin/profile", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  const bio = page.getByLabel("Bio");
  await bio.fill("zz one");
  await save(page);
  await bio.fill("zz one and two");
  await page.goBack();
  await expect(page).toHaveURL("/admin");
  await page.goForward();
  await expect(bio).toHaveValue("zz one and two");
  await expect(page.locator(".side-form form")).toHaveAttribute("inert");
  await expect(state(page)).toHaveText("Saving");
  go();
  await expect(state(page)).toContainText("Unsaved changes");
  await expect(page.locator(".side-form form")).not.toHaveAttribute("inert");
  expect((await row()).bio).toBe("zz one");
  await expect(bio).toHaveValue("zz one and two");
  // The form knows what the server has now, so also the very first text is a change.
  await bio.fill(before.bio);
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  expect((await row()).bio).toBe(before.bio);
});

test("a save that fails after a click on another page asks first", async ({ page }) => {
  await visit(page, "/admin/profile");
  let cut = () => {};
  const held = new Promise<void>((done) => (cut = done));
  await page.route("**/admin/profile", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await held;
    await route.abort();
  });
  await page.getByLabel("Bio").fill("zz not saved");
  await save(page);
  await page.locator('.side a[href="/admin/faqs"]').click();
  cut();
  await expect(page.getByRole("alertdialog")).toContainText("Leave without saving?");
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Bio")).toHaveValue("zz not saved");
});

test("nothing can be typed that React would not hear", async ({ page }) => {
  let start = () => {};
  const held = new Promise<void>((done) => (start = done));
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await page.goto("/admin/profile", { waitUntil: "commit" });
  const fields = [page.getByLabel("Name", { exact: true }), page.getByLabel("Bio")];
  await expect(fields[0]!).toBeVisible();
  for (const field of fields) {
    await field.focus();
    await page.keyboard.type("early ");
  }
  const early = await Promise.all(fields.map((field) => field.inputValue()));
  start();
  await awake(page);
  await page.getByLabel("Line above your name").fill("zz late");
  expect(await Promise.all(fields.map((field) => field.inputValue()))).toEqual(early);
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  expect(await row()).toMatchObject({ name: early[0]!.trim(), bio: early[1]!.trim() });
});

test("the portrait opens in the full view of the home page", async ({ page }) => {
  await visit(page, "/admin/profile");
  const face = page.getByRole("button", { name: /^View portrait/ });
  await face.click();
  const view = page.locator(".quick.photo");
  await expect(view.getByRole("button", { name: "Close" })).toBeVisible();
  await expect
    .poll(async () => (await view.locator(".frame").boundingBox())!.width)
    .toBeGreaterThan(600);
  await page.keyboard.press("Escape");
  await expect(view).toHaveCount(0);
  await expect(face).toBeFocused();
});

test("a switch is saved at once, and the frame shows its section", async ({ page }) => {
  await sql`update profile set section_visibility = '{}'`;
  const site = await visit(page, "/admin/settings");
  const skills = page.getByRole("switch", { name: /^Skills/ });
  await skills.click();
  await expect(skills).toHaveText("Hidden");
  await expect(site.locator("#skills")).toHaveCount(0);
  await expect(page.locator("#toasts")).toContainText("Section hidden");
  expect((await row()).section_visibility).toEqual({ skills: false });
  await page.locator("#toasts").getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await row()).section_visibility).toEqual({ skills: true });
  await skills.hover();
  await expect.poll(async () => Math.abs(await top(site, "skills"))).toBeLessThan(200);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("two tabs change the profile: each writes only its own field", async ({ page, context }) => {
  await sql`update profile set hero_tagline = 'zz line'`;
  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  for (const tab of [page, other]) await visit(tab, "/admin/profile");
  await page.getByLabel("Bio").fill("zz bio of the first tab");
  await page.getByLabel("Roles").fill("zz role");
  await save(page);
  await expect(state(page)).toContainText("Saved at");
  await other.getByLabel("Line above your name").fill("");
  await save(other);
  await expect(state(other)).toContainText("Saved at");
  expect(await row()).toMatchObject({
    name: before.name,
    bio: "zz bio of the first tab",
    roles: ["zz role"],
    // Emptied, so it is empty.
    hero_tagline: null,
  });
});

test("two switches at the same moment are both saved", async ({ page, context }) => {
  await sql`update profile set section_visibility = '{"about": true}'`;
  const other = await context.newPage();
  for (const tab of [page, other]) await visit(tab, "/admin/settings", { frame: false });
  // The row is held until both saves wait for it.
  await sql.begin(async (tx) => {
    await tx`select id from profile for update`;
    await page.getByRole("switch", { name: /^Skills/ }).click();
    await other.getByRole("switch", { name: /^FAQ/ }).click();
    await expect
      .poll(
        async () =>
          (
            await sql`select count(*)::int as n from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`
          )[0]!.n,
      )
      .toBe(2);
  });
  for (const tab of [page, other])
    await expect(tab.locator("#toasts")).toContainText("Section hidden");
  expect((await row()).section_visibility).toEqual({ about: true, skills: false, faq: false });
});

test("a switch that is not saved goes back", async ({ page, context }) => {
  await sql`update profile set section_visibility = '{}'`;
  const site = await visit(page, "/admin/settings");
  const services = page.getByRole("switch", { name: /^Services/ });
  await context.setOffline(true);
  await services.click();
  await expect(page.getByRole("listitem").filter({ has: services })).toContainText(
    "You are offline. The switch is back where it was.",
  );
  await expect(services).toBeChecked();
  await expect(site.locator("#services")).toHaveCount(1);
  await context.setOffline(false);
  expect((await row()).section_visibility).toEqual({});
});

test("taglines: the dialog shows the words, the save shows them on the site", async ({ page }) => {
  const saved = await sql`select id, active from taglines`;
  try {
    await sql`update taglines set active = false`;
    await visit(page, "/admin/taglines", { frame: false });
    await expect(page.getByText(/No tagline is active/)).toBeVisible();
    await page.getByRole("button", { name: "Add tagline" }).click();
    const dialog = page.getByRole("dialog");
    const words = dialog.getByLabel("Tagline", { exact: true });
    await words.fill("zz words that are much too long for this");
    await words.press("End");
    await words.press("x");
    await dialog.getByRole("button", { name: "Add tagline" }).click();
    await expect(dialog.getByText("Shorten it by 1 character.")).toBeVisible();
    await words.fill("Zz ship it");
    const view = dialog.getByRole("img", { name: "Preview of the second section" });
    await expect(view).toHaveText("Zz ship it");
    // The words fit in the box.
    const box = (await view.boundingBox())!;
    const text = (await view.locator(".says").boundingBox())!;
    expect(text.width).toBeLessThan(box.width);
    expect(text.height).toBeLessThan(box.height);
    await dialog.getByRole("button", { name: "Add tagline" }).click();
    await expect(dialog).toBeHidden();
    const site = page.frameLocator(".site-frame iframe");
    await expect(site.locator("#drop .pin > .say")).toHaveText("Zz ship it");
  } finally {
    await sql`delete from taglines where text = 'Zz ship it'`;
    for (const { id, active } of saved)
      await sql`update taglines set active = ${active} where id = ${id}`;
  }
});
