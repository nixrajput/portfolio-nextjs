import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { awake, signInAsAdmin } from "./admin-session";

// These tests write. They need a throwaway database, and they remove what they add.
const url = process.env.DATABASE_URL ?? "";
const dummy = /zz_dummy/.test(url);
test.skip(!dummy, "needs a throwaway database (zz_dummy_...)");
test.describe.configure({ mode: "default" });

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf-8");
const sql = dummy ? postgres(url, { max: 2, onnotice: () => {} }) : null!;
const clear = () => sql`delete from projects where repo like 'zz-dummy-%'`;
const rows = () =>
  sql`select repo, title, tags, hidden, featured, "order" from projects
      where repo like 'zz-dummy-%' order by "order"`;

const offer = (repo: string, title: string, drawn: boolean) => ({
  repo,
  title,
  language: "Go",
  description: `What ${repo} does.`,
  tags: ["CLI", "Self-hosted"],
  drawn,
});
const OFFERS = [
  offer("zz-dummy-one", "Dummy One", true),
  offer("zz-dummy-two", "Dummy Two", false),
  offer("zz-dummy-three", "Dummy Three", true),
];
/** Answers in place of GitHub. */
const give = (page: Page, body: object = {}) =>
  page.route("**/api/admin/github-repos", (route) =>
    route.fulfill({ json: { repos: OFFERS, untagged: [], ...body } }),
  );
const open = async (page: Page) => {
  await page.goto("/admin/projects");
  await awake(page);
  await page.getByRole("button", { name: "Add from GitHub" }).click();
};
const box = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true });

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

test("chosen repositories are added, hidden and last, and one is switched on", async ({ page }) => {
  const [{ last }] = (await sql`select max("order") as last from projects`) as [{ last: number }];
  await give(page);
  await open(page);
  await expect(box(page, "zz-dummy-one")).toBeChecked();
  await expect(box(page, "zz-dummy-two")).not.toBeChecked();
  await box(page, "zz-dummy-two").check();
  await box(page, "zz-dummy-three").uncheck();
  await page.getByLabel("Title of zz-dummy-two").fill("My second");
  await page.getByRole("button", { name: "Add 2 projects" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByText("2 projects added. They are hidden until you switch them on."),
  ).toBeVisible();
  const added = { tags: ["CLI", "Self-hosted"], hidden: true, featured: false };
  expect([...(await rows())]).toEqual([
    { repo: "zz-dummy-one", title: "Dummy One", order: last + 1, ...added },
    { repo: "zz-dummy-two", title: "My second", order: last + 2, ...added },
  ]);

  // The list behind shows them without a reload.
  const shown = page.getByRole("switch", { name: "On the site: My second" });
  await expect(shown).not.toBeChecked();
  await shown.click();
  await expect(page.getByText("Visible now")).toBeVisible();
  await expect.poll(async () => (await rows()).map((r) => r.hidden)).toEqual([true, false]);
});

test("one that was added meanwhile is skipped, and a failed save keeps the choices", async ({
  page,
}) => {
  await give(page);
  await open(page);
  await page.getByLabel("Title of zz-dummy-one").fill("Renamed");
  await box(page, "zz-dummy-two").check();
  await page.route("**/admin/projects", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByRole("button", { name: "Add 3 projects" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't add" })).toContainText(
    "Your choices are still here.",
  );
  expect(await rows()).toHaveLength(0);
  await expect(page.getByLabel("Title of zz-dummy-one")).toHaveValue("Renamed");
  await expect(box(page, "zz-dummy-two")).toBeChecked();
  await page.unroute("**/admin/projects");

  await sql`insert into projects (repo, title, "order") values ('zz-dummy-three', 'Mine', 900)`;
  await page.getByRole("button", { name: "Add 3 projects" }).click();
  await expect(page.getByText("2 projects added, 1 was in your list already.")).toBeVisible();
  expect((await rows()).map((r) => r.title)).toEqual(["Mine", "Renamed", "Dummy Two"]);
});

test("empty tags are filled, and tags that came meanwhile stay", async ({ page }) => {
  await sql`insert into projects (repo, title, "order") values
    ('zz-dummy-a', 'A', 900), ('zz-dummy-b', 'B', 901)`;
  const untagged = ["zz-dummy-a", "zz-dummy-b"].map((repo) => ({ repo, tags: ["SVG"] }));
  await give(page, { untagged });
  await open(page);
  const fill = page.getByRole("button", { name: "Fill empty tags" });
  await expect(fill).toBeVisible();
  await sql`update projects set tags = '["Mine"]' where repo = 'zz-dummy-b'`;
  await fill.click();
  await expect(page.getByText("Tags added to 1 project.")).toBeVisible();
  expect((await rows()).map((r) => r.tags)).toEqual([["SVG"], ["Mine"]]);
});

test("by keyboard: choose, rename, add, and the focus goes back", async ({ page }) => {
  await give(page);
  await open(page);
  await expect(page.getByRole("heading", { name: "Add from GitHub" })).toBeFocused();
  await box(page, "zz-dummy-two").focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Title of zz-dummy-two")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Keep choosing" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Title of zz-dummy-two")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("!");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add from GitHub" })).toBeFocused();
  expect((await rows()).map((r) => r.title)).toEqual(["Dummy One", "Dummy Two!", "Dummy Three"]);
});

test("without a session the list is refused, and the dialog says why", async ({
  page,
  context,
  request,
}) => {
  const answer = await request.get("/api/admin/github-repos");
  expect(answer.status()).toBe(401);
  expect(await answer.json()).toEqual({ error: "Unauthorized" });

  await page.goto("/admin/projects");
  await awake(page);
  await context.clearCookies();
  await page.getByRole("button", { name: "Add from GitHub" }).click();
  await expect(page.getByText("You are signed out. Log in, then try again.")).toBeVisible();
  await signInAsAdmin(context);
  await give(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(box(page, "zz-dummy-one")).toBeChecked();
});

for (const colorScheme of ["light", "dark"] as const)
  test(`axe finds nothing in the dialog, and it fits on a phone, ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await give(page, { untagged: [{ repo: "zz-dummy-a", tags: ["SVG"] }] });
    await open(page);
    await page.getByLabel("Title of zz-dummy-one").fill("");
    await page.getByRole("button", { name: "Add 2 projects" }).click();
    await expect(page.getByText("Enter a title.")).toBeVisible();
    await page.evaluate(AXE);
    const found = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
      const { violations } = await axe.run("dialog");
      return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join()}`);
    });
    expect(found).toEqual([]);
    const over = await page
      .locator("dialog .mid")
      .evaluate((el) => [
        el.scrollWidth - el.clientWidth,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ]);
    expect(over).toEqual([0, 0]);
  });
