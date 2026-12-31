import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { awake, signInAsAdmin } from "./admin-session";

const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf-8");

// These tests write. They need a throwaway database, and they remove what they add. The names
// start with "yy-", because admin-shell.spec.ts removes every "zz-" and can run at the same time.
const url = process.env.DATABASE_URL ?? "";
const dummy = /zz_dummy/.test(url);
test.skip(!dummy, "needs a throwaway database (zz_dummy_...)");
test.describe.configure({ mode: "default" });

const sql = dummy ? postgres(url, { max: 2, onnotice: () => {} }) : null!;

type List = {
  path: string;
  table: string;
  column: string;
  one: string;
  /** Labels and what is typed, without the name. */
  fill: [label: string, text: string][];
  nameLabel: string;
  /** Columns of a second record, made in the database. */
  more: Record<string, string>;
  section: string;
  /** The names in the section of the site, in their order. */
  names: string;
  icon?: boolean;
};

const LISTS: List[] = [
  {
    path: "faqs",
    table: "faqs",
    column: "question",
    one: "question",
    nameLabel: "Question",
    fill: [["Answer", "An answer."]],
    more: { answer: "b" },
    section: "#faq",
    names: "summary",
  },
  {
    path: "services",
    table: "services",
    column: "title",
    one: "service",
    nameLabel: "Title",
    fill: [
      ["Short description", "Short."],
      ["Full description", "The full text."],
    ],
    more: { description: "b" },
    section: "#services",
    names: "h3",
  },
  {
    path: "experiences",
    table: "experiences",
    column: "role",
    one: "experience",
    nameLabel: "Role",
    fill: [
      ["Organisation", "Dummy Org"],
      ["Period", "Jan 2020 - Feb 2020"],
      ["Description", "One\nTwo"],
    ],
    more: { org: "Dummy Org", period: "2020" },
    section: "#experience",
    names: "h3",
  },
  {
    path: "funding-links",
    table: "funding_links",
    column: "label",
    one: "funding link",
    nameLabel: "Label",
    fill: [["Link", "https://example.com/a"]],
    more: { url: "https://example.com/b" },
    section: "#support",
    names: ".vessel",
  },
  {
    path: "social-links",
    table: "social_links",
    column: "platform",
    one: "social link",
    nameLabel: "Platform",
    fill: [["Link", "https://example.com/a"]],
    more: { url: "https://example.com/b" },
    section: "#contact",
    names: ".social a",
  },
  {
    path: "skills",
    table: "skills",
    column: "name",
    one: "skill",
    nameLabel: "Name",
    fill: [["Category", "yy-group"]],
    more: { category: "yy-group", icon_path: "/skills/react.svg" },
    section: "#skills",
    names: ".skill > span:last-child",
    icon: true,
  },
];

const clean = async () => {
  for (const { table, column } of LISTS)
    await sql`delete from ${sql(table)} where ${sql(column)} like 'yy-%'`;
};
test.beforeAll(async () => {
  if (dummy) await clean();
});
test.afterAll(async () => {
  if (!dummy) return;
  await clean();
  await sql.end();
});

test.beforeEach(async ({ context, page }) => {
  await signInAsAdmin(context);
  await page.setViewportSize({ width: 1440, height: 900 });
});

/** Opens a page and waits for its scripts. */
async function visit(page: Page, path: string) {
  await page.goto(`/admin/${path}`);
  await awake(page);
}
const toast = (page: Page) => page.locator("#toasts");
const dialog = (page: Page) => page.getByRole("dialog");
/** Answers the upload in place of Vercel Blob, after "hold". */
const answerUpload = (page: Page, hold: Promise<void> = Promise.resolve()) =>
  page.route("**/api/admin/upload", async (route) => {
    await hold;
    await route.fulfill({ status: 201, json: { url: "/skills/react.svg" } });
  });
const pickIcon = (page: Page) =>
  page
    .getByTestId("icon-file")
    .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from("png") });

/** What the section of the site lists of ours, once the page is made anew. */
async function onSite(page: Page, { section, names }: List, wanted: string[]) {
  await expect(async () => {
    await page.goto("/");
    const all = await page
      .locator(`${section} ${names}`)
      .evaluateAll((els) =>
        els.map((el) => el.getAttribute("aria-label") ?? el.textContent!.trim()),
      );
    expect(all.filter((name) => name.startsWith("yy-"))).toEqual(wanted);
  }).toPass({ timeout: 15_000 });
}

for (const list of LISTS) {
  test(`${list.path}: add, change, move, delete and undo, and the site shows it`, async ({
    page,
  }) => {
    test.slow();
    const { table, column, one, nameLabel } = list;
    const read = () =>
      sql`select * from ${sql(table)} where ${sql(column)} like 'yy-%' order by "order"`;
    await answerUpload(page);

    await visit(page, list.path);
    const top = page.locator(".top-line").getByRole("button", { name: `Add ${one}` });
    await top.click();
    await dialog(page).getByLabel(nameLabel, { exact: true }).fill("yy-one");
    for (const [label, text] of list.fill)
      await dialog(page).getByLabel(label, { exact: true }).fill(text);
    if (list.icon) await pickIcon(page);
    await dialog(page)
      .getByRole("button", { name: `Add ${one}` })
      .click();
    await expect(dialog(page)).toBeHidden();
    await expect(toast(page)).toContainText("added");
    const [added] = await read();
    const [{ max }] = (await sql`select max("order") from ${sql(table)}
      where ${sql(column)} not like 'zz-%'`) as [{ max: number }];
    expect(added!.order).toBeGreaterThanOrEqual(max);

    await page.getByRole("button", { name: "Edit yy-one" }).click();
    await dialog(page).getByLabel(nameLabel, { exact: true }).fill("yy-first");
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await read()).toEqual([{ ...added, [column]: "yy-first" }]);

    await sql`insert into ${sql(table)} ${sql({ ...list.more, [column]: "yy-second", order: max + 1 })}`;
    await visit(page, list.path);
    if (list.path === "skills") {
      const from = page.getByRole("button", { name: "Edit yy-second" });
      await from.scrollIntoViewIfNeeded();
      const [a, b] = [
        await from.boundingBox(),
        await page.getByRole("button", { name: "Edit yy-first" }).boundingBox(),
      ];
      await page.mouse.move(a!.x + a!.width / 2, a!.y + 30);
      await page.mouse.down();
      await page.mouse.move(b!.x + b!.width / 2, b!.y + 40, { steps: 6 });
      await page.mouse.up();
      await expect(dialog(page)).toBeHidden();
    } else {
      await page.getByRole("button", { name: "Move yy-second" }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Enter");
    }
    await expect(toast(page)).toContainText("Order saved");
    expect((await read()).map((row) => row[column])).toEqual(["yy-second", "yy-first"]);
    await onSite(page, list, ["yy-second", "yy-first"]);

    await visit(page, list.path);
    const [before] = await read();
    if (list.path === "skills") {
      await page.getByRole("button", { name: "Edit yy-second" }).click();
      await dialog(page).getByRole("button", { name: "Delete" }).click();
    } else await page.getByRole("button", { name: "Delete yy-second" }).click();
    const question = page.getByRole("alertdialog");
    await expect(question).toContainText('"yy-second" leaves your site at once.');
    await question.getByRole("button", { name: "Delete" }).click();
    await expect(page.locator("[data-id]").filter({ hasText: "yy-second" })).toHaveCount(0);
    expect(await read()).toHaveLength(1);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(page.locator("[data-id]").filter({ hasText: "yy-second" })).toHaveCount(1);
    expect((await read())[0]).toEqual(before);

    await sql`delete from ${sql(table)} where ${sql(column)} = 'yy-second'`;
    await visit(page, list.path);
    if (list.path === "skills") {
      await page.getByRole("button", { name: "Edit yy-first" }).click();
      await dialog(page).getByRole("button", { name: "Delete" }).click();
    } else await page.getByRole("button", { name: "Delete yy-first" }).click();
    await question.getByRole("button", { name: "Delete" }).click();
    await expect(toast(page)).toContainText("Deleted");
    await onSite(page, list, []);
  });
}

test("Escape, pressed again and again, never closes the dialog with typed text", async ({
  page,
}) => {
  await visit(page, "faqs");
  await page.getByRole("button", { name: "Add question" }).click();
  const record = page.getByRole("dialog");
  const question = page.getByRole("alertdialog");
  await record.getByLabel("Question").fill("yy-escape");
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Escape");
    await expect(question).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(question).toHaveCount(0);
    await expect(record.getByLabel("Question")).toBeVisible();
  }
  await expect(record.getByLabel("Question")).toHaveValue("yy-escape");
});

test("a question gives the focus back, and the keys go on from there", async ({ page }) => {
  await sql`insert into faqs (question, answer, "order") values ('yy-focus', 'a', 980)`;
  await visit(page, "faqs");
  const remove = page.getByRole("button", { name: "Delete yy-focus" });
  const question = page.getByRole("alertdialog");
  // Safari does not focus a button that the mouse clicks.
  await remove.click();
  await expect(question.getByRole("button", { name: "Keep it" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(question.getByRole("button", { name: "Keep it" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
  await expect(remove).toBeFocused();

  await page.keyboard.press("Enter");
  await question.getByRole("button", { name: "Delete" }).focus();
  await page.keyboard.press("Enter");
  await expect(remove).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("a card moves with the mouse by its grip", async ({ page }) => {
  const rows = await sql`select id from faqs where question not like 'zz-%' order by "order"`;
  await visit(page, "faqs");
  const grips = page.locator(".ask-row .grip");
  const [a, b] = [await grips.nth(0).boundingBox(), await grips.nth(1).boundingBox()];
  await page.mouse.move(a!.x + 20, a!.y + 20);
  await page.mouse.down();
  await page.mouse.move(a!.x + 20, b!.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect(toast(page)).toContainText("Order saved");
  const now = async () =>
    (await sql`select id from faqs where question not like 'zz-%' order by "order"`).map(
      (r) => r.id,
    );
  const was = rows.map((r) => r.id);
  expect(await now()).toEqual([was[1], was[0], ...was.slice(2)]);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect.poll(now).toEqual(was);
});

test("one funding link is the main link", async ({ page }) => {
  const before = await sql`select id, "primary" from funding_links`;
  await visit(page, "funding-links");
  try {
    await page.locator(".top-line").getByRole("button", { name: "Add funding link" }).click();
    await dialog(page).getByLabel("Label", { exact: true }).fill("yy-main");
    await dialog(page).getByLabel("Link", { exact: true }).fill("https://example.com/main");
    await dialog(page).getByRole("button", { name: "Mug to go" }).click();
    await dialog(page).getByRole("switch", { name: "Main link" }).click();
    await dialog(page).getByRole("button", { name: "Add funding link" }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await sql`select label, drawing from funding_links where "primary"`).toEqual([
      { label: "yy-main", drawing: "mug" },
    ]);
  } finally {
    await sql`delete from funding_links where label = 'yy-main'`;
    for (const row of before)
      await sql`update funding_links set "primary" = ${row.primary} where id = ${row.id}`;
  }
});

test("two deletes and a save: each delete keeps its own Undo", async ({ page }) => {
  await sql`insert into faqs (question, answer, "order")
    values ('yy-del-1', 'a', 970), ('yy-del-2', 'a', 971), ('yy-del-3', 'a', 972)`;
  const left = async () =>
    (await sql`select question from faqs where question like 'yy-del-%' order by 1`).map(
      (row) => row.question,
    );
  await visit(page, "faqs");
  for (const name of ["yy-del-1", "yy-del-2"]) {
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("button", { name: `Delete ${name}` })).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Edit yy-del-3" }).click();
  await dialog(page).getByLabel("Answer").fill("b");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(toast(page)).toContainText("Changes saved");
  const undo = toast(page).getByRole("button", { name: "Undo" });
  await expect(undo).toHaveCount(2);
  const of = (name: string) => toast(page).locator(".toast").filter({ hasText: name });
  await of("yy-del-1").getByRole("button", { name: "Undo" }).click();
  await expect.poll(left).toEqual(["yy-del-1", "yy-del-3"]);
  await of("yy-del-2").getByRole("button", { name: "Undo" }).click();
  await expect.poll(left).toEqual(["yy-del-1", "yy-del-2", "yy-del-3"]);
});

test("two tabs change one record: each writes only its own field", async ({ page, context }) => {
  await sql`insert into experiences (role, org, period, location, description, "order")
    values ('yy-tabs', 'Old org', '2020', 'Pune', '["one"]', 960)`;
  const row = async () =>
    (
      await sql`select org, period, location, description, "order" from experiences
      where role = 'yy-tabs'`
    )[0];
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await visit(tab, "experiences");
    await tab.getByRole("button", { name: "Edit yy-tabs" }).click();
  }
  await dialog(page).getByLabel("Organisation").fill("New org");
  await dialog(page).getByLabel("Description").fill("one\ntwo");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(toast(page)).toContainText("Changes saved");
  // An optional field that he empties is empty.
  await dialog(other).getByLabel("Location").fill("");
  await dialog(other).getByRole("button", { name: "Save changes" }).click();
  await expect(toast(other)).toContainText("Changes saved");
  expect(await row()).toEqual({
    org: "New org",
    period: "2020",
    location: null,
    description: ["one", "two"],
    order: 960,
  });
});

test("the Undo of a main link makes no second main link", async ({ page }) => {
  const before = await sql`select id, "primary" from funding_links`;
  try {
    await sql`update funding_links set "primary" = false`;
    await sql`insert into funding_links (label, url, "primary", "order")
      values ('yy-old-main', 'https://example.com/o', true, 960),
        ('yy-new-main', 'https://example.com/n', false, 961)`;
    await visit(page, "funding-links");
    await page.getByRole("button", { name: "Delete yy-old-main" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Edit yy-new-main" }).click();
    await dialog(page).getByRole("switch", { name: "Main link" }).click();
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(dialog(page)).toBeHidden();
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: "Edit yy-old-main" })).toBeVisible();
    expect(await sql`select label from funding_links where "primary"`).toEqual([
      { label: "yy-new-main" },
    ]);
  } finally {
    await sql`delete from funding_links where label like 'yy-%-main'`;
    for (const row of before)
      await sql`update funding_links set "primary" = ${row.primary} where id = ${row.id}`;
  }
});

test("an icon that is uploading is neither lost nor saved half", async ({ page }) => {
  let arrive!: () => void;
  await answerUpload(page, new Promise((done) => (arrive = done)));
  await sql`insert into skills (name, category, icon_path, "order")
    values ('yy-icon', 'yy-group', '/skills/docker.svg', 900)`;
  const icon = async () =>
    (await sql`select icon_path from skills where name = 'yy-icon'`)[0]!.icon_path;
  await visit(page, "skills");
  await page.getByRole("button", { name: "Edit yy-icon" }).click();
  await pickIcon(page);
  await expect(page.getByRole("progressbar")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("The icon is still uploading.")).toBeVisible();
  expect(await icon()).toBe("/skills/docker.svg");
  arrive();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(dialog(page)).toBeHidden();
  expect(await icon()).toBe("/skills/react.svg");
});

test("back and forward keep the text of a dialog, for its record only", async ({ page }) => {
  await sql`insert into faqs (question, answer, "order")
    values ('yy-a', 'first answer', 900), ('yy-b', 'second answer', 901)`;
  const answer = dialog(page).getByLabel("Answer");
  const forth = async () => {
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("FAQs");
    await expect(dialog(page)).toHaveCount(0);
    await page.goForward();
    await expect(page.getByRole("heading", { level: 1, name: "FAQs" })).toBeAttached();
  };
  await visit(page, "");
  await page.locator('.side a[href="/admin/faqs"]').click();
  await page.getByRole("button", { name: "Edit yy-a" }).click();
  await answer.fill("A long answer");
  await forth();
  await expect(dialog(page).getByRole("heading")).toHaveText("Edit question");
  await expect(dialog(page).getByLabel("Question", { exact: true })).toHaveValue("yy-a");
  await expect(answer).toHaveValue("A long answer");
  await expect(dialog(page)).toContainText("Your unsaved changes are back.");

  // Discarded: gone, and never in another record.
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await page.getByRole("button", { name: "Edit yy-b" }).click();
  await expect(answer).toHaveValue("second answer");
  await answer.fill("Another long answer");
  await forth();
  await expect(answer).toHaveValue("Another long answer");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect((await sql`select answer from faqs where question = 'yy-b'`)[0]!.answer).toBe(
    "Another long answer",
  );
  await forth();
  await expect(page.getByRole("button", { name: "Edit yy-a" })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);

  // A new record too.
  await page.locator(".top-line").getByRole("button", { name: "Add question" }).click();
  await answer.fill("An answer without a question");
  await forth();
  await expect(dialog(page).getByRole("heading")).toHaveText("Add question");
  await expect(answer).toHaveValue("An answer without a question");

  // The text of a record that was deleted elsewhere goes nowhere else.
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await page.getByRole("button", { name: "Edit yy-a" }).click();
  await answer.fill("For a record that goes");
  await page.goBack();
  await sql`delete from faqs where question = 'yy-a'`;
  await page.locator('.side a[href="/admin/faqs"]').click();
  await expect(page.getByRole("button", { name: "Edit yy-b" })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
});

/** Opens the questions with a page before them, and holds each save back until "go" or "cut". */
async function heldQuestions(page: Page) {
  let end: (how: "go" | "cut") => void = () => {};
  const held = new Promise<"go" | "cut">((done) => (end = done));
  await visit(page, "");
  await page.locator('.side a[href="/admin/faqs"]').click();
  await expect(page.getByRole("heading", { level: 1, name: "FAQs" })).toBeVisible();
  await page.route("**/admin/faqs", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if ((await held) === "cut") return route.abort();
    await route.continue();
  });
  return {
    go: () => end("go"),
    cut: () => end("cut"),
    async back() {
      await page.goBack();
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("FAQs");
      await expect(dialog(page)).toHaveCount(0);
    },
  };
}

test("back and forward while a new entry saves: it is there once", async ({ page }) => {
  const held = await heldQuestions(page);
  await page.locator(".top-line").getByRole("button", { name: "Add question" }).click();
  await dialog(page).getByLabel("Question", { exact: true }).fill("yy-once");
  await dialog(page).getByLabel("Answer").fill("one");
  await dialog(page).getByRole("button", { name: "Add question" }).click();
  await held.back();
  await page.goForward();
  await expect(dialog(page).getByLabel("Answer")).toHaveValue("one");
  await dialog(page).locator("[type=submit]").click();
  await expect(dialog(page).locator("[type=submit]")).toHaveText("Saving");
  held.go();
  await expect(dialog(page)).toHaveCount(0);
  await expect(toast(page)).toContainText("Question added");
  await expect(page.getByRole("button", { name: "Edit yy-once" })).toHaveCount(1);
  expect(await sql`select answer from faqs where question = 'yy-once'`).toHaveLength(1);
});

test("back and forward while a change saves: no newer text gets lost", async ({ page }) => {
  await sql`insert into faqs (question, answer, "order") values ('yy-again', 'old', 900)`;
  const held = await heldQuestions(page);
  const answer = dialog(page).getByLabel("Answer");
  await page.getByRole("button", { name: "Edit yy-again" }).click();
  await answer.fill("one");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await held.back();
  await page.goForward();
  await expect(answer).toHaveValue("one");
  // It takes no text that the end of the save would throw away.
  await expect(dialog(page).locator(".mid")).toHaveAttribute("inert");
  held.go();
  await expect(dialog(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Edit yy-again" }).click();
  await expect(answer).toHaveValue("one");
});

test("back and forward while a save runs that fails: the dialog says so", async ({ page }) => {
  await sql`insert into faqs (question, answer, "order") values ('yy-fails', 'old', 900)`;
  const held = await heldQuestions(page);
  await page.getByRole("button", { name: "Edit yy-fails" }).click();
  await dialog(page).getByLabel("Answer").fill("one");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await held.back();
  await page.goForward();
  await expect(dialog(page).getByLabel("Answer")).toHaveValue("one");
  held.cut();
  await expect(dialog(page)).toContainText("We couldn't save this question");
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.unroute("**/admin/faqs");
  await dialog(page).getByLabel("Answer").fill("one and two");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(dialog(page)).toHaveCount(0);
  const [row] = await sql`select answer from faqs where question = 'yy-fails'`;
  expect(row!.answer).toBe("one and two");
});

for (const width of [320, 390, 1440])
  test(`every message can be read to its end at ${width} px`, async ({ page }) => {
    await clean();
    const names = [
      "yy-one with a long name, as a real question of a visitor has it, from the first word to the last?",
      `yy-two-${"withoutanyspace".repeat(6)}`,
      "yy-three",
    ];
    for (const name of [...names, "yy-cut"])
      await sql`insert into faqs (question, answer, "order") values (${name}, 'old', 900)`;
    const held = await heldQuestions(page);
    await page.setViewportSize({ width, height: 640 });
    await page.getByRole("button", { name: "Edit yy-cut" }).click();
    await dialog(page).getByLabel("Answer").fill("one");
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await held.back();
    held.cut();
    const failed = page.locator(".toast", { hasText: "Open the page again to find your changes." });
    await expect(failed).toBeVisible();

    const whole = () =>
      page.locator(".toast").evaluateAll((all) =>
        all.map((el) => {
          const [box, text] = [el.getBoundingClientRect(), el.querySelector("span")!];
          return (
            text.scrollWidth <= text.clientWidth &&
            text.scrollHeight <= text.clientHeight &&
            box.left >= 0 &&
            box.right <= innerWidth
          );
        }),
      );
    expect(await whole()).toEqual([true]);
    await expect(failed.locator(".lucide-circle-alert")).toBeVisible();
    await expect(failed.locator(".lucide-circle-check")).toHaveCount(0);

    await page.unroute("**/admin/faqs");
    await sql`delete from faqs where question = 'yy-cut'`;
    await visit(page, "faqs");
    for (const name of names) {
      // By keyboard, because the messages can stand over the last rows.
      await page.getByRole("button", { name: `Delete ${name}` }).press("Enter");
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
      await expect(toast(page)).toContainText(name);
      // As if the mouse were on it, so that it stays until all of them are measured.
      await page.locator(".toast").last().dispatchEvent("pointerover");
    }
    expect(await whole()).toEqual([true, true, true]);
    for (const undo of await toast(page).getByRole("button", { name: "Undo" }).all()) {
      await undo.scrollIntoViewIfNeeded();
      await expect(undo).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

test("the preview shows a saved social link", async ({ page }) => {
  await sql`insert into social_links (platform, url, "order") values ('yy-net', 'https://example.com/n', 900)`;
  await visit(page, "social-links");
  const site = page.frameLocator(".site-frame iframe");
  await expect(site.locator('#contact a[aria-label="yy-net"]')).toBeAttached({ timeout: 15_000 });
  // One address that the preview refuses must not stop the others.
  await sql`insert into social_links (platform, url, "order") values ('yy-old', 'example', 901)`;
  await visit(page, "social-links");
  await expect(page.locator(".it").filter({ hasText: "yy-old" })).toBeVisible();
  await expect(site.locator('#contact a[aria-label="yy-net"]')).toBeAttached({ timeout: 15_000 });
});

/** The parts of a card, and how the browser draws them. */
const look = (page: Page, parts: string[]) =>
  page.evaluate((selectors) => {
    const keys = [
      "fontSize",
      "fontWeight",
      "lineHeight",
      "color",
      "backgroundColor",
      "borderRadius",
      "letterSpacing",
      "position",
      "animationName",
      "display",
    ];
    return selectors.map((selector) => {
      const el = document.querySelector(selector);
      if (!el) return `${selector} is missing`;
      const style = getComputedStyle(el) as unknown as Record<string, string>;
      // A box without text of its own passes the type of the page on, and it shows nowhere.
      const text = [...el.childNodes].some((n) => n.nodeType === 3);
      return keys.filter((key) => text || !/^(font|line)/.test(key)).map((key) => style[key]);
    });
  }, parts);

test("the card in the list is the card of the site", async ({ page }) => {
  const cards: Record<string, [section: string, parts: string[]]> = {
    faqs: ["#faq", [".ask summary", ".ask-drop", ".ask p"]],
    services: [
      "#services",
      [".svc", ".svc h3", ".svc .first p", ".svc .sv", ".svc .flood", ".svc-turn"],
    ],
    experiences: ["#experience", [".job", ".job .when", ".job h3", ".job .org", ".bead"]],
    "funding-links": ["#support", [".vessel", ".vessel .cupful", ".vessel span"]],
    skills: ["#skills", [".tray", ".tray h3", ".skill", ".dew", ".dew img"]],
  };
  await page.goto("/");
  const site: Record<string, unknown> = {};
  for (const [path, [section, parts]] of Object.entries(cards))
    site[path] = await look(
      page,
      parts.map((part) => `${section} ${part}`),
    );
  for (const [path, [, parts]] of Object.entries(cards)) {
    await visit(page, path);
    expect(
      await look(
        page,
        parts.map((part) => `.admin .page ${part}`),
      ),
      path,
    ).toEqual(site[path]);
  }
});

test("no list is wider than a phone, and a service card starts folded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const { path } of LISTS) {
    await visit(page, path);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, path).toBe(0);
  }
  await visit(page, "services");
  await expect(page.locator(".admin .svc[data-folded]").first()).toBeVisible();
  await expect(
    page.locator(".admin .svc:not([data-folded])").filter({ has: page.locator(".svc-turn") }),
  ).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds nothing in the lists and the dialog, ${colorScheme}`, async ({ page }) => {
    test.slow();
    // Without motion everything stands still, so axe reads the colours that he reads.
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const check = (box: string) =>
      page.evaluate(async (selector) => {
        const axe = (window as unknown as { axe: typeof import("axe-core") }).axe;
        const { violations } = await axe.run(selector);
        return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
      }, box);
    for (const { path, one } of LISTS) {
      await visit(page, path);
      await page.evaluate(AXE);
      expect(await check("#main"), path).toEqual([]);
      await page
        .locator(".top-line")
        .getByRole("button", { name: `Add ${one}` })
        .click();
      await dialog(page)
        .getByRole("button", { name: `Add ${one}` })
        .click();
      await expect(dialog(page).getByRole("alert").first()).toBeVisible();
      expect(await check("dialog"), `${path}, dialog`).toEqual([]);
    }
  });
}
