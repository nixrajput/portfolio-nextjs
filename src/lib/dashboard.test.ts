// @vitest-environment node
import { getTableColumns, getTableName, type Table } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import { beforeEach, expect, test, vi } from "vitest";
import * as schema from "@/db/schema";
import { loadDashboard } from "./dashboard";
import { getWords } from "./testimonials/words";

// The real query builder, with a stand-in for the wire: whole rows, or the counts of a table.
const tables = vi.hoisted(() => ({}) as Record<string, unknown[][]>);
vi.mock("@/db/client", () => ({
  db: drizzle(async (sql) => ({ rows: tables[/from "(\w+)"/.exec(sql)![1]!] ?? [[0, 0]] })),
}));

const row = (table: Table, values: Record<string, unknown>) =>
  Object.keys(getTableColumns(table)).map((key) => values[key] ?? null);
const fill = (table: Table, rows: Record<string, unknown>[]) => {
  tables[getTableName(table)] = rows.map((values) => row(table, values));
};
const voice = (id: string, email: string | null, status = "pending") => ({
  id,
  email,
  status,
  name: id,
  relationship: "Colleague",
  content: "Words.",
  featured: false,
  createdAt: "2026-12-29 15:44:00+00",
});
const project = (id: number, more: object) => ({
  id,
  repo: `repo-${id}`,
  title: `Repo ${id}`,
  tags: [],
  screenshots: [],
  featured: false,
  hidden: false,
  order: id,
  ...more,
});

beforeEach(() => {
  for (const name of Object.keys(tables)) delete tables[name];
  tables.profile = [[{}]];
  fill(schema.projects, []);
  fill(schema.githubCache, []);
  fill(schema.testimonials, []);
});

test("the same address twice gets the hint, no address does not", async () => {
  fill(schema.testimonials, [
    voice("a", "Ann@example.test"),
    voice("b", "ann@example.test", "rejected"),
    voice("c", "ben@example.test"),
    voice("d", null),
    voice("e", null),
  ]);
  const words = await getWords();
  expect(words.filter((w) => w.twice).map((w) => w.id)).toEqual(["a", "b"]);
  expect(words[0]!.sent.replace(/\s/g, " ")).toBe("2026-12-29, 9:14 PM IST");
});

test("hidden projects count, but are no top picks", async () => {
  fill(schema.projects, [
    project(1, { featured: true, art: "siphon" }),
    project(2, { featured: true, hidden: true }),
    project(3, { coverImage: "/cover.webp" }),
    project(4, { repo: "siphon" }),
  ]);
  const { picks, bare, bareCount, tally } = await loadDashboard();
  expect(picks.map((p) => p.repo)).toEqual(["repo-1"]);
  expect(bare.map((p) => [p.repo, p.hidden])).toEqual([["repo-2", true]]);
  expect(bareCount).toBe(1);
  expect(tally[0]).toMatchObject({ n: 4, sub: "1 hidden" });
});

test("a hidden section is not called visible", async () => {
  tables.profile = [[{ faq: false, contact: false }]];
  const { tally } = await loadDashboard();
  const sub = (label: string) => tally.find((t) => t.label === label);
  expect(sub("FAQs")!.sub).toBe("section hidden");
  expect(sub("Social links")!.sub).toBe("section hidden");
  expect(sub("Services")!.sub).toBe("on your site");
  expect(sub("Sections")).toMatchObject({ n: 7, sub: "2 hidden" });
});
