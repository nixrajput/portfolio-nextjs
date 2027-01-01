// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { mockAuth, rows } = vi.hoisted(() => ({ mockAuth: vi.fn(), rows: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/db/client", () => ({ db: { select: () => ({ from: rows }) } }));

import { GET } from "./route";

const repo = (name: string, over = {}) => ({
  name,
  full_name: `nixrajput/${name}`,
  html_url: `https://github.com/nixrajput/${name}`,
  description: "A tool",
  homepage: null,
  language: "Go",
  stargazers_count: 1,
  forks_count: 0,
  open_issues_count: 0,
  topics: ["cli", "go"],
  fork: false,
  archived: false,
  private: false,
  pushed_at: "2026-01-01T00:00:00Z",
  ssh_url: "git@github.com:secret",
  ...over,
});
const github = vi.fn<typeof fetch>();
const answer = (repos: object[]) => github.mockResolvedValue(new Response(JSON.stringify(repos)));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", github);
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockAuth.mockResolvedValue({ user: { name: "Admin" } });
  rows.mockResolvedValue([]);
});
afterEach(() => vi.unstubAllGlobals());

it("needs a session, and asks nobody without one", async () => {
  mockAuth.mockResolvedValue(null);
  const res = await GET();
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: "Unauthorized" });
  expect(github).not.toHaveBeenCalled();
  expect(rows).not.toHaveBeenCalled();
});

it("sends the suggestions, and nothing else of the answer of GitHub", async () => {
  answer([repo("siphon"), repo("zz-tool")]);
  expect(await (await GET()).json()).toEqual({
    repos: [
      {
        repo: "siphon",
        language: "Go",
        description: "A tool",
        title: "siphon",
        tags: ["CLI"],
        drawn: true,
      },
      {
        repo: "zz-tool",
        language: "Go",
        description: "A tool",
        title: "Zz Tool",
        tags: ["CLI"],
        drawn: false,
      },
    ],
    untagged: [],
  });
  expect(String(github.mock.calls[0]![0])).toContain("sort=pushed");
  expect(github.mock.calls[0]![1]).toMatchObject({ cache: "no-store" });
});

it("puts those with a drawing first, each group in the order of GitHub", async () => {
  answer([repo("x"), repo("siphon"), repo("y"), repo("get_time_ago")]);
  const { repos } = await (await GET()).json();
  expect(repos.map((r: { repo: string }) => r.repo)).toEqual(["siphon", "get_time_ago", "x", "y"]);
});

it("leaves out private, archived and forked ones, and those that are projects already", async () => {
  rows.mockResolvedValue([{ repo: "Mine", tags: ["Go"] }]);
  answer([
    repo("secret", { private: true }),
    // Without the mark nothing says that it is public.
    repo("unknown", { private: undefined }),
    repo("old", { archived: true }),
    repo("copy", { fork: true }),
    repo("mine"),
    // The address of the page that adds a project.
    repo("new"),
    repo("good"),
  ]);
  const { repos } = await (await GET()).json();
  expect(repos.map((r: { repo: string }) => r.repo)).toEqual(["good"]);
});

it("names the projects without tags that GitHub has topics for", async () => {
  rows.mockResolvedValue([
    { repo: "a", tags: [] },
    { repo: "b", tags: ["Mine"] },
    { repo: "c", tags: [] },
    { repo: "d", tags: [] },
    { repo: "gone", tags: [] },
  ]);
  answer([
    repo("a", { archived: true }),
    repo("b"),
    repo("c", { topics: [] }),
    repo("d", { private: true }),
  ]);
  expect(await (await GET()).json()).toEqual({
    repos: [],
    untagged: [{ repo: "a", tags: ["CLI"] }],
  });
});

it.each([
  ["refuses", () => github.mockResolvedValue(new Response("no", { status: 403 }))],
  ["does not answer", () => github.mockRejectedValue(new TypeError("fetch failed"))],
])("answers 502 without a detail when GitHub %s", async (_, fail) => {
  fail();
  const res = await GET();
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: "GitHub did not answer" });
});
