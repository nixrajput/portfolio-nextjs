// @vitest-environment node
import { getTableName, type SQL, type Table } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, test, vi } from "vitest";
import nextConfig from "../../../../next.config";

const rows: Record<string, Record<string, unknown>[]> = {};
const read: string[] = [];
const getRepo = vi.fn();
const getReadme = vi.fn();
const dialect = new PgDialect();

/** Answers a select as far as these tests need it: each parameter of "where" has to fit a column. */
function select(table: Table) {
  const name = getTableName(table);
  read.push(name);
  const all = rows[name] ?? [];
  const where = (condition: SQL) => {
    const { sql, params } = dialect.sqlToQuery(condition);
    const columns = [...sql.matchAll(/"\w+"\."(\w+)"/g)].map((m) => m[1]!);
    // Postgres refuses a text that holds a NUL.
    if (params.some((p) => String(p).includes("\0"))) throw new Error("invalid byte sequence");
    return Promise.resolve(all.filter((row) => columns.every((c, i) => row[c] === params[i])));
  };
  return Object.assign(Promise.resolve(all), { where });
}

vi.mock("@/db/client", () => ({ db: { select: () => ({ from: select }) } }));
vi.mock("@/lib/github", () => ({ getRepo, getReadme, getUserStats: vi.fn() }));
const { GET, revalidate } = await import("./route");

const project = (repo: string, over: Record<string, unknown> = {}) => ({
  repo,
  title: repo,
  customBlurb: null,
  tags: [],
  featured: false,
  order: 0,
  hidden: false,
  coverImage: null,
  kind: null,
  art: null,
  artSvg: null,
  ...over,
});
const ask = (repo: string) =>
  GET(new Request(`http://x/art/${repo}`), { params: Promise.resolve({ repo }) });

beforeEach(() => {
  vi.clearAllMocks();
  read.length = 0;
  rows.projects = [
    project("siphon", { art: "siphon" }),
    project("by-kind", { kind: "cli" }),
    project("tile"),
    project("secret", { art: "siphon", hidden: true }),
  ];
  // Older than the cache time, so the home page would ask GitHub again.
  rows.github_cache = [{ repo: "by-kind", language: "Rust", fetchedAt: new Date(0) }];
});

describe("GET /art/[repo]", () => {
  test("answers with the drawing as an SVG", async () => {
    const response = await ask("siphon");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
    expect(await response.text()).toContain('class="siphon-art"');
    expect(revalidate).toBe(43200);
  });

  test("a drawing by kind takes the language that the database holds", async () => {
    expect(await (await ask("by-kind")).text()).toContain(">Rust</text>");
  });

  test.each(["zz-unknown", "secret"])(
    "answers 404 for %s after one look at the projects",
    async (repo) => {
      expect((await ask(repo)).status).toBe(404);
      expect(read).toEqual(["projects"]);
      expect(getRepo).not.toHaveBeenCalled();
    },
  );

  test.each(["zz\0nul", "a b", "a/b"])(
    "answers 404 for %j, which no repository is named, without a query",
    async (repo) => {
      expect((await ask(repo)).status).toBe(404);
      expect(read).toEqual([]);
    },
  );

  test("answers 404 for a project without a drawing", async () => {
    expect((await ask("tile")).status).toBe(404);
  });

  test("never asks GitHub, however old the cache is", async () => {
    for (const repo of ["siphon", "by-kind", "tile"]) await ask(repo);
    expect(getRepo).not.toHaveBeenCalled();
    expect(getReadme).not.toHaveBeenCalled();
  });

  test("the address runs no script and loads nothing", async () => {
    const rules = await nextConfig.headers!();
    const own = rules.findIndex((r) => r.source === "/art/:repo");
    // Of two rules for one header, Next keeps the later one.
    expect(own).toBeGreaterThan(rules.findIndex((r) => r.source === "/:path*"));
    expect(rules[own]!.headers).toEqual([
      {
        key: "Content-Security-Policy",
        value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
      { key: "X-Content-Type-Options", value: "nosniff" },
    ]);
  });
});
