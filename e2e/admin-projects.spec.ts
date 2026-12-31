import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { awake, signInAsAdmin } from "./admin-session";

// These tests write. They need a throwaway database, and they remove what they add.
const url = process.env.DATABASE_URL ?? "";
const dummy = /zz_dummy/.test(url);
test.skip(!dummy, "needs a throwaway database (zz_dummy_...)");
// One after the other: all of them use one dummy project.
test.describe.configure({ mode: "default" });

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf-8");
const REPO = "zz-dummy-project";
const sql = dummy ? postgres(url, { max: 2, onnotice: () => {} }) : null!;
const clear = () => sql`delete from projects where repo like 'zz-dummy-%'`;
const row = async (repo = REPO) => (await sql`select * from projects where repo = ${repo}`)[0];
const add = () =>
  sql`insert into projects (repo, title, "order", art) values (${REPO}, 'zz dummy', 900, 'siphon')`;

test.beforeEach(async ({ context, page }) => {
  await clear();
  await signInAsAdmin(context);
  await page.setViewportSize({ width: 1440, height: 900 });
});
test.afterAll(async () => {
  if (!dummy) return;
  await clear();
  await sql.end();
});

/** Opens a page and waits for its scripts. */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await awake(page);
}
const save = (page: Page) => page.getByRole("button", { name: "Save changes" }).click();
const saved = (page: Page) => expect(page.getByText(/^Saved at /)).toBeVisible();

test("a project is added, renamed, found, changed and hidden again", async ({ page }) => {
  await visit(page, "/admin/projects");
  await page.getByRole("link", { name: "Add project" }).click();
  await page.getByLabel("GitHub repository").fill(REPO);
  await page.getByLabel("Title", { exact: true }).fill("zz dummy");
  await save(page);
  await expect(page).toHaveURL(`/admin/projects/${REPO}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Edit zz dummy");
  await expect(page.getByText("Project added")).toBeVisible();

  // Another repository name is another address. The page must not say that the project is gone.
  const gone = page.getByText("This project is gone");
  let wasGone = false;
  void gone.waitFor({ timeout: 8000 }).then(
    () => (wasGone = true),
    () => {},
  );
  await page.getByLabel("GitHub repository").fill(`${REPO}-2`);
  await save(page);
  await expect(page).toHaveURL(`/admin/projects/${REPO}-2`);
  await expect(page.getByLabel("GitHub repository")).toHaveValue(`${REPO}-2`);
  expect(wasGone).toBe(false);

  await page.getByRole("link", { name: "Projects", exact: true }).last().click();
  await page.getByRole("searchbox").fill("zz dummy");
  await expect(page.getByText("1 project shown")).toBeAttached();
  const shown = page.getByRole("switch", { name: "On the site: zz dummy" });
  await shown.click();
  await expect(page.getByText("Hidden now")).toBeVisible();
  await expect.poll(async () => (await row(`${REPO}-2`))?.hidden).toBe(true);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await row(`${REPO}-2`))?.hidden).toBe(false);
  await expect(shown).toBeChecked();
});

test("a save leaves alone what another tab changed", async ({ page }) => {
  await add();
  await visit(page, `/admin/projects/${REPO}`);
  await page.getByLabel("Title", { exact: true }).fill("zz dummy two");
  await sql`update projects set "order" = 950, tags = '["Other tab"]' where repo = ${REPO}`;
  await save(page);
  await saved(page);
  expect(await row()).toMatchObject({ title: "zz dummy two", order: 950, tags: ["Other tab"] });
});

test("an SVG is cleaned on the server, a refused one keeps the old picture", async ({ page }) => {
  await add();
  await visit(page, `/admin/projects/${REPO}`);
  await page.getByRole("button", { name: "Upload your own" }).click();
  const input = page.locator('.picker input[type="file"]');
  const file = (text: string) => ({
    name: "a.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(text),
  });
  // The first SVG after a server start is slow, because the server loads its cleaner then.
  const answer = page.waitForResponse("**/api/admin/upload");
  await input.setInputFiles(file("<svg><rect/></svg>"));
  await answer;
  await expect(page.locator(".picker + .err")).toHaveText(
    "This SVG has no size. Export it with a viewBox.",
  );
  await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden();

  const bad = `<svg viewBox="0 0 9 9" onload="window.hacked=1"><script>window.hacked=1</script><rect id="a" width="9" height="9"/></svg>`;
  await input.setInputFiles(file(bad));
  await expect(page.getByRole("button", { name: "Your art" })).toBeVisible();
  // What the browser sends is not trusted: the text is changed on its way.
  let changed = 0;
  await page.route(`**/admin/projects/${REPO}`, async (route) => {
    const body = route.request().postData();
    if (route.request().method() !== "POST" || !body) return route.continue();
    const postData = body.replace(
      /<rect /,
      () => (changed++, String.raw`<script>window.hacked=1</script><rect onclick='1' `),
    );
    await route.continue({ postData });
  });
  await save(page);
  await saved(page);
  expect(changed).toBe(1);
  const { art, art_svg: text } = (await row())!;
  expect(art).toBeNull();
  expect(text).toMatch(/^<svg /);
  expect(text).toContain("<rect");
  expect(text).not.toMatch(/script|onload|onclick|hacked/);
  await page.unroute(`**/admin/projects/${REPO}`);

  // Then a drawing by kind clears it.
  await page.getByRole("button", { name: "Drawing by kind" }).click();
  await page.locator(".cell", { hasText: "Web app" }).click();
  await save(page);
  await expect.poll(async () => (await row())?.kind).toBe("web");
  expect(await row()).toMatchObject({ art: null, art_svg: null, cover_image: null });
});

test("signed out, deleted elsewhere: the text stays, and the page says why", async ({
  page,
  context,
}) => {
  await add();
  await visit(page, `/admin/projects/${REPO}`);
  const title = page.getByLabel("Title", { exact: true });
  await title.fill("zz dummy typed");
  await context.clearCookies();
  await save(page);
  await expect(page.getByRole("alertdialog")).toContainText("You are signed out");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(title).toHaveValue("zz dummy typed");
  expect((await row())?.title).toBe("zz dummy");

  await signInAsAdmin(context);
  await clear();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/This entry no longer exists/)).toBeVisible();
  await expect(title).toHaveValue("zz dummy typed");
});

test("delete asks first, and Undo brings the same project back", async ({ page }) => {
  await add();
  const before = await row();
  await visit(page, "/admin/projects");
  await page.getByRole("button", { name: "Delete zz dummy" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Deleted")).toBeVisible();
  expect(await row()).toBeUndefined();
  // The message comes before the new rows, and the old card would count as the restored one.
  await expect(page.getByRole("button", { name: "Delete zz dummy" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Delete zz dummy" })).toBeVisible();
  expect(await row()).toEqual(before);
});

test("a card is dragged to another place, and Undo puts the order back", async ({ page }) => {
  const order = () => sql`select repo, "order" from projects order by "order", id`;
  const before = await order();
  await visit(page, "/admin/projects");
  const cards = page.locator(".picks > .pick");
  const titles = () => cards.locator("h3").allTextContents();
  // The list streams in after the shell, hidden until React puts it in its place.
  await expect(cards.nth(1)).toBeVisible();
  const was = await titles();
  const from = (await cards.nth(0).locator(".grip").boundingBox())!;
  const to = (await cards.nth(1).boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(titles).toEqual([was[1], was[0], ...was.slice(2)]);
  await expect(page.getByText("Order saved")).toBeVisible();
  expect(await order()).not.toEqual(before);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(titles).toEqual(was);
  await expect.poll(order).toEqual(before);
});

test("an unknown repository shows that the project is gone", async ({ page }) => {
  await visit(page, "/admin/projects/zz-dummy-nothing");
  await expect(page.getByRole("heading", { name: "This project is gone" })).toBeVisible();
});

const PNG = { name: "a.png", mimeType: "image/png", buffer: Buffer.from("png") };
const PIC = "https://nixrajput.com/images/zz-late.png";
/** Holds the answer of each upload back until "arrive" is called. */
async function holdUploads(page: Page) {
  let arrive = () => {};
  const held = new Promise<void>((done) => (arrive = done));
  await page.route("**/api/admin/upload", async (route) => {
    await held;
    await route.fulfill({ status: 201, json: { url: PIC } }).catch(() => {});
  });
  return () => arrive();
}
/** Holds the next save back. "go" lets it through, "cut" breaks its connection. */
async function holdSave(page: Page, path: string) {
  let end: (how: "go" | "cut") => void = () => {};
  const held = new Promise<"go" | "cut">((done) => (end = done));
  await page.route(`**${path}`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if ((await held) === "cut") return route.abort();
    await route.continue();
  });
  return { go: () => end("go"), cut: () => end("cut") };
}
const blurb = (page: Page) => page.getByLabel("Your own text");
const question = (page: Page) => page.getByRole("alertdialog");
const bar = (page: Page) => page.locator(".savebar");

test("what is typed or pasted while the bar says Saved stays", async ({ page }) => {
  await add();
  await visit(page, `/admin/projects/${REPO}`);
  await page.getByLabel("Title", { exact: true }).fill("zz dummy 2");
  await save(page);
  await saved(page);
  await blurb(page).click();
  // One input event with the whole text, as a paste makes it.
  await page.keyboard.insertText("A pasted text");
  await expect(blurb(page)).toHaveValue("A pasted text");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await save(page);
  await saved(page);
  await blurb(page).press("End");
  await page.keyboard.type(" and more", { delay: 30 });
  await expect(blurb(page)).toHaveValue("A pasted text and more");
  await save(page);
  await expect.poll(async () => (await row())?.custom_blurb).toBe("A pasted text and more");
});

test("back and forward keep the typed text, for this project only", async ({ page }) => {
  await add();
  await sql`insert into projects (repo, title, "order", art) values ('zz-dummy-b', 'zz other', 901, 'siphon')`;
  await visit(page, "/admin/projects");
  await page.getByRole("link", { name: "Edit zz dummy" }).click();
  await blurb(page).fill("Ten minutes of work");
  await page.getByLabel("Link of a screenshot").fill("https://nixrajput.com/images/wait");
  await page.goBack();
  await expect(page).toHaveURL("/admin/projects");

  await page.getByRole("link", { name: "Edit zz other" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("zz other");
  await expect(blurb(page)).toHaveValue("");
  await expect(bar(page)).toHaveCount(0);
  await page.goBack();
  await page.getByRole("link", { name: "Add project" }).click();
  await expect(blurb(page)).toHaveValue("");
  await expect(bar(page)).toHaveCount(0);
  await page.goBack();

  // Another tab changes another field meanwhile.
  await sql`update projects set "order" = 950 where repo = ${REPO}`;
  await page.getByRole("link", { name: "Edit zz dummy" }).click();
  await expect(blurb(page)).toHaveValue("Ten minutes of work");
  await expect(page.getByLabel("Link of a screenshot")).toHaveValue(
    "https://nixrajput.com/images/wait",
  );
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await page.getByLabel("Link of a screenshot").fill("");
  await save(page);
  await saved(page);
  expect(await row()).toMatchObject({ custom_blurb: "Ten minutes of work", order: 950 });

  // Saved, thrown away or left on purpose: nothing comes back.
  await visit(page, `/admin/projects/${REPO}`);
  await expect(blurb(page)).toHaveValue("Ten minutes of work");
  await expect(bar(page)).toHaveCount(0);
  await blurb(page).fill("thrown away");
  await page.getByRole("button", { name: "Discard" }).click();
  await visit(page, `/admin/projects/${REPO}`);
  await expect(blurb(page)).toHaveValue("Ten minutes of work");
  await blurb(page).fill("left");
  await page.locator(".back").click();
  await question(page).getByRole("button", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL("/admin/projects");
  await page.getByRole("link", { name: "Edit zz dummy" }).click();
  await expect(blurb(page)).toHaveValue("Ten minutes of work");
  await expect(bar(page)).toHaveCount(0);
});

test("a new project is not saved without the pictures that still upload", async ({ page }) => {
  const arrive = await holdUploads(page);
  await visit(page, "/admin/projects/new");
  await page.getByLabel("GitHub repository").fill(REPO);
  await page.getByLabel("Title", { exact: true }).fill("zz dummy");
  await page.getByRole("button", { name: "Upload your own" }).click();
  await page.locator('.picker input[type="file"]').setInputFiles(PNG);
  await page.locator("input[type=file][multiple]").setInputFiles([PNG, PNG]);
  await expect(page.getByRole("progressbar")).toBeVisible();
  await save(page);
  await expect(bar(page)).toContainText("still uploading");
  expect(await row()).toBeUndefined();
  arrive();
  await expect(page.locator(".shots2 li")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Your cover image" })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page).toHaveURL(`/admin/projects/${REPO}`);
  expect(await row()).toMatchObject({ cover_image: PIC, screenshots: [PIC, PIC] });
});

test("leaving during an upload asks, and Discard drops the upload", async ({ page }) => {
  await add();
  const arrive = await holdUploads(page);
  await visit(page, `/admin/projects/${REPO}`);
  const shots = page.locator("input[type=file][multiple]");
  await shots.setInputFiles([PNG, PNG]);
  await page.locator(".back").click();
  await expect(question(page)).toContainText("Leave without saving?");
  await question(page).getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(bar(page)).toHaveCount(0);
  const answered = page.waitForResponse("**/api/admin/upload");
  arrive();
  await answered;
  await shots.setInputFiles([PNG]);
  await expect(page.locator(".shots2 li")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Add screenshots" })).toBeVisible();
  await expect(page.locator(".shots2 li")).toHaveCount(1);
});

test("a pasted link counts without a click on Add or Use", async ({ page }) => {
  await visit(page, "/admin/projects/new");
  await page.getByLabel("GitHub repository").fill(REPO);
  await page.getByLabel("Title", { exact: true }).fill("zz dummy");
  const shot = page.getByLabel("Link of a screenshot");
  await shot.fill("nixrajput.com/one.png");
  await save(page);
  await expect(shot).toBeFocused();
  await expect(shot).toHaveAccessibleDescription(/Enter a full link/);
  expect(await row()).toBeUndefined();
  await shot.fill(PIC);
  await page.getByRole("button", { name: "Upload your own" }).click();
  await page.getByLabel("Link of a cover image").fill(`${PIC}?cover`);
  await page.locator(".savebar .primary").click();
  await expect(page).toHaveURL(`/admin/projects/${REPO}`);
  expect(await row()).toMatchObject({ screenshots: [PIC], cover_image: `${PIC}?cover` });
});

test("leaving while it saves waits, and asks when something is not saved", async ({ page }) => {
  await add();
  const path = `/admin/projects/${REPO}`;
  const title = page.getByLabel("Title", { exact: true });
  const leave = () => page.locator('.side a[href="/admin/skills"]').click();
  await visit(page, path);

  // The save fails after the click.
  let held = await holdSave(page, path);
  await title.fill("zz one");
  await save(page);
  await leave();
  held.cut();
  await expect(question(page)).toContainText("Leave without saving?");
  await question(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(path);
  await expect(title).toHaveValue("zz one");
  await page.unroute(`**${path}`);

  // Newer text waits.
  held = await holdSave(page, path);
  await page.getByRole("button", { name: "Try again" }).click();
  await title.fill("zz one two");
  await leave();
  held.go();
  await expect(question(page)).toBeVisible();
  await expect.poll(async () => (await row())?.title).toBe("zz one");
  await question(page).getByRole("button", { name: "Save and leave" }).click();
  await expect(page).toHaveURL("/admin/skills");
  expect((await row())?.title).toBe("zz one two");
  await page.unroute(`**${path}`);

  // All is saved: no question.
  await visit(page, path);
  held = await holdSave(page, path);
  await title.fill("zz three");
  await save(page);
  await leave();
  held.go();
  await expect(page).toHaveURL("/admin/skills");
  expect((await row())?.title).toBe("zz three");
});

test("back while a save runs that fails: the page says so, and the text is still there", async ({
  page,
}) => {
  await add();
  const path = `/admin/projects/${REPO}`;
  await visit(page, "/admin/projects");
  await page.getByRole("link", { name: "Edit zz dummy" }).click();
  const held = await holdSave(page, path);
  await blurb(page).fill("not saved");
  await save(page);
  await page.goBack();
  await expect(page).toHaveURL("/admin/projects");
  held.cut();
  await expect(page.locator("#toasts")).toContainText("We couldn't save zz dummy.");
  await page.getByRole("link", { name: "Edit zz dummy" }).click();
  await expect(blurb(page)).toHaveValue("not saved");
});

test("nothing can be typed that React would not hear", async ({ page }) => {
  await add();
  let start = () => {};
  const held = new Promise<void>((done) => (start = done));
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await page.goto(`/admin/projects/${REPO}`, { waitUntil: "commit" });
  const title = page.getByLabel("Title", { exact: true });
  await expect(title).toBeVisible();
  await title.focus();
  await page.keyboard.type("early ");
  await blurb(page).focus();
  await page.keyboard.type("early ");
  const early = [await title.inputValue(), await blurb(page).inputValue()];
  start();
  await awake(page);
  await blurb(page).pressSequentially("late");
  expect([await title.inputValue(), await blurb(page).inputValue()]).toEqual([
    early[0],
    `${early[1]}late`,
  ]);
  await save(page);
  await saved(page);
  expect(await row()).toMatchObject({ title: early[0], custom_blurb: `${early[1]}late` });
});

test("wide screens: the list stands beside the top picks, and nothing is too wide", async ({
  page,
}) => {
  await visit(page, "/admin/projects");
  const left = (name: string) =>
    page.getByRole("heading", { name }).evaluate((el) => el.getBoundingClientRect().left);
  for (const [width, beside] of [
    [1920, true],
    [1440, false],
    [390, false],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    expect((await left("More projects")) > (await left("Top picks")) + 100).toBe(beside);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width}`).toBe(0);
  }
});

for (const colorScheme of ["light", "dark"] as const)
  test(`axe finds nothing in the list, the editor and its picker, ${colorScheme}`, async ({
    page,
  }) => {
    // Without motion everything stands still, so axe reads the colours that he reads.
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const check = async (where: string) => {
      const found = await page.evaluate(async () => {
        const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
        const { violations } = await axe.run("#main");
        return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join()}`);
      });
      expect(found, where).toEqual([]);
    };
    await visit(page, "/admin/projects");
    await page.evaluate(AXE);
    await check("list");
    await visit(page, "/admin/projects/siphon");
    await page.evaluate(AXE);
    await check("editor");
    for (const tab of ["Drawing by kind", "Upload your own"]) {
      await page.getByRole("button", { name: tab }).click();
      await check(tab);
    }
  });
