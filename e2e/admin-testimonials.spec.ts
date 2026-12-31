import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { signInAsAdmin } from "./admin-session";

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf-8");

// These tests write. They need a throwaway database, and they remove what they add.
const url = process.env.DATABASE_URL ?? "";
const dummy = /zz_dummy/.test(url);
test.skip(!dummy, "needs a throwaway database (zz_dummy_...)");
// One after the other: all of them share one list.
test.describe.configure({ mode: "default" });

const sql = dummy ? postgres(url, { max: 1, onnotice: () => {} }) : null!;
const clear = () => sql`delete from testimonials where name like 'zz words%'`;
test.afterAll(async () => {
  if (!dummy) return;
  await clear();
  await sql.end();
});
test.beforeEach(async ({ context }) => {
  await clear();
  await signInAsAdmin(context);
});

type Status = "pending" | "approved" | "rejected";
/** A dummy that stands before all others. */
const add = (name: string, status: Status = "pending", order = -9) => sql`
  insert into testimonials (name, email, relationship, content, status, "order")
  values (${name}, 'zz-words@example.test', 'Colleague', 'A dummy text.', ${status}, ${order})`;
const read = async (name: string) =>
  (await sql`select * from testimonials where name = ${name}`)[0]!;

async function visit(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator(".admin .side .pill")).toBeAttached();
}
const card = (page: Page, name: string) =>
  page.locator(".read").filter({ has: page.getByText(name, { exact: true }) });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const undo = (page: Page) => page.locator("#toasts").getByRole("button", { name: "Undo" }).click();
const answer = (page: Page, name: string) =>
  page.getByRole("alertdialog").getByRole("button", { name }).click();
const note = (page: Page) => page.locator(".page-note");

test("approve and undo, in the database too", async ({ page }) => {
  await add("zz words A");
  await add("zz words B", "rejected");
  await visit(page, "/admin/testimonials");
  await expect(card(page, "zz words A")).toContainText("Maybe sent twice");
  await expect(card(page, "zz words A")).toContainText("zz-words@example.test, only you see this");
  await button(page, "Approve: zz words A").click();
  await expect(card(page, "zz words A")).toHaveCount(0);
  await expect(page.locator("#toasts")).toContainText("Published");
  expect((await read("zz words A")).status).toBe("approved");
  await undo(page);
  await expect(card(page, "zz words A")).toBeVisible();
  await expect.poll(async () => (await read("zz words A")).status).toBe("pending");
});

test("several decisions, one right after the other", async ({ page }) => {
  for (const name of ["zz words A", "zz words B", "zz words C"]) await add(name);
  await visit(page, "/admin/testimonials");
  await button(page, "Approve: zz words A").click();
  await button(page, "Reject: zz words B").click();
  await button(page, "Approve: zz words C").click();
  await expect(card(page, "zz words")).toHaveCount(0);
  await expect
    .poll(async () => [
      (await read("zz words A")).status,
      (await read("zz words B")).status,
      (await read("zz words C")).status,
    ])
    .toEqual(["approved", "rejected", "approved"]);
  await page.reload();
  await page.getByRole("button", { name: /^Published/ }).click();
  await expect(card(page, "zz words A")).toBeVisible();
  await expect(card(page, "zz words C")).toBeVisible();
});

test("show first, delete and undo keep the whole row", async ({ page }) => {
  await add("zz words A", "approved");
  await visit(page, "/admin/testimonials");
  await page.getByRole("button", { name: /^Published/ }).click();
  await button(page, "Show first: zz words A").click();
  await expect(page.locator("#toasts")).toContainText("Shown first");
  const before = await read("zz words A");
  expect(before.featured).toBe(true);

  await button(page, "Delete: zz words A").click();
  await answer(page, "Keep it");
  await expect(button(page, "Delete: zz words A")).toBeFocused();
  await button(page, "Delete: zz words A").click();
  await answer(page, "Delete");
  await expect(card(page, "zz words A")).toHaveCount(0);
  await expect(page.locator("#toasts")).toContainText("Deleted");
  expect(await read("zz words A")).toBeUndefined();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await undo(page);
  await expect(card(page, "zz words A")).toBeVisible();
  expect(await read("zz words A")).toEqual(before);
});

test("offline, signed out and gone: the card comes back or goes, and the page says why", async ({
  page,
  context,
}) => {
  await add("zz words A");
  await visit(page, "/admin/testimonials");
  await context.setOffline(true);
  await button(page, "Approve: zz words A").click();
  await expect(note(page)).toContainText("You are offline.");
  await expect(card(page, "zz words A")).toBeVisible();
  await context.setOffline(false);

  await context.clearCookies();
  await button(page, "Approve: zz words A").click();
  await answer(page, "Not now");
  await expect(note(page)).toContainText("You are signed out.");
  await expect(card(page, "zz words A")).toBeVisible();
  expect((await read("zz words A")).status).toBe("pending");
  await signInAsAdmin(context);

  await clear();
  await button(page, "Reject: zz words A").click();
  await expect(note(page)).toContainText("This entry no longer exists.");
  await expect(card(page, "zz words A")).toHaveCount(0);
});

test("two columns from 1800 px, and never wider than the window", async ({ page }) => {
  await add("zz words A");
  await add("zz words B");
  await visit(page, "/admin/testimonials");
  const columns = () =>
    page
      .locator(".reads")
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  for (const [width, wanted] of [
    [320, 1],
    [1799, 1],
    [1800, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    expect(await columns(), `${width}`).toBe(wanted);
    expect(await over(page), `${width}`).toBe(0);
  }
});

const over = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the dashboard shows the next one after a decision", async ({ page }) => {
  await add("zz words A", "pending", -9);
  await add("zz words B", "pending", -8);
  await visit(page, "/admin");
  await expect(page.locator(".read")).toHaveCount(1);
  await expect(card(page, "zz words A")).toBeVisible();
  await button(page, "Approve: zz words A").click();
  await expect(card(page, "zz words B")).toBeVisible();
  await expect(page.locator("#toasts")).toContainText("Published");
  expect((await read("zz words A")).status).toBe("approved");
  const waiting = async () =>
    (await sql`select count(*)::int as n from testimonials where status = 'pending'`)[0]!.n;
  await expect(page.locator(".admin .side .nav > .opt .due")).toContainText(`${await waiting()}`);
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await over(page)).toBe(0);
});

for (const path of ["/admin", "/admin/testimonials"])
  test(`${path} has no accessibility fault that axe finds`, async ({ page }) => {
    await add("zz words A");
    await sql`update testimonials set linkedin_url = 'https://www.linkedin.com/in/zz-words',
      website_url = 'https://example.test' where name = 'zz words A'`;
    // Without motion everything stands still, so axe reads the colours that the admin reads.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await visit(page, path);
    await page.evaluate(AXE);
    const faults = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
      const { violations } = await axe.run(document);
      return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join()}`);
    });
    expect(faults).toEqual([]);
  });
