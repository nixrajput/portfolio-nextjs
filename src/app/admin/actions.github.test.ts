// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, github, rows, values, set, returning, store, transaction } = vi.hoisted(() => {
  const rows = vi.fn();
  const returning = vi.fn();
  const store = vi.fn();
  const values = vi.fn((list: { repo: string }[]) => ({
    onConflictDoNothing: () => ({ returning: async () => list.map(({ repo }) => ({ repo })) }),
    onConflictDoUpdate: async ({ set }: { set: object }) => store(list, Object.keys(set)),
  }));
  const set = vi.fn(() => ({ where: () => ({ returning }) }));
  const tx = {
    select: vi.fn(() => ({ from: rows })),
    insert: vi.fn(() => ({ values })),
    update: vi.fn(() => ({ set })),
  };
  const transaction = vi.fn((run: (t: typeof tx) => Promise<unknown>) => run(tx));
  return { mockAuth: vi.fn(), github: vi.fn(), store, rows, values, set, returning, transaction };
});
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@/db/client", () => ({ db: { transaction } }));
vi.mock("@/lib/github", () => ({ listPublicRepos: github }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { revalidatePath } from "next/cache";
import { addProjects, fillEmptyTags } from "./actions";

const one = (repo: string, over = {}) => ({ repo, title: `The ${repo}`, tags: ["CLI"], ...over });

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.mockResolvedValue({ user: { name: "Admin" } });
  rows.mockResolvedValue([{ repo: "siphon", order: 7 }]);
  returning.mockResolvedValue([{ id: 1 }]);
  github.mockResolvedValue([]);
});

describe("addProjects", () => {
  it("needs an admin", async () => {
    mockAuth.mockResolvedValue(null);
    const result = await addProjects({ projects: [one("a")] });
    expect(result).toMatchObject({ ok: false, kind: "signed-out" });
    expect(transaction).not.toHaveBeenCalled();
    expect(github).not.toHaveBeenCalled();
  });

  const live = (name: string) => ({
    name,
    stargazers_count: 4,
    forks_count: 2,
    language: "Go",
    description: `About ${name}`,
    homepage: "https://a.example",
    topics: ["x"],
  });

  it("stores what GitHub says about the added ones only, as old and without a README", async () => {
    github.mockResolvedValue([live("siphon"), live("a"), live("other")]);
    await addProjects({ projects: [one("a"), one("siphon"), one("unknown")] });
    expect(store.mock.calls).toEqual([
      [
        [
          {
            repo: "a",
            stars: 4,
            forks: 2,
            language: "Go",
            description: "About a",
            homepage: "https://a.example",
            readmeExcerpt: null,
            fetchedAt: new Date(0),
          },
        ],
        // The README of an older row stays.
        ["stars", "forks", "language", "description", "homepage", "fetchedAt"],
      ],
    ]);
  });

  it("adds them also when GitHub does not answer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    github.mockRejectedValue(new Error("down"));
    expect(await addProjects({ projects: [one("a")] })).toEqual({ ok: true, count: 1 });
    expect(store).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("adds them hidden, after the last one, whatever else the browser sends", async () => {
    const more = { hidden: false, featured: true, order: 0, artSvg: "<svg/>", id: 1 };
    const result = await addProjects({ projects: [one("a", more), one("b", { title: " B " })] });
    expect(result).toEqual({ ok: true, count: 2 });
    expect(values.mock.calls).toEqual([
      [
        [
          { repo: "a", title: "The a", tags: ["CLI"], hidden: true, featured: false, order: 8 },
          { repo: "b", title: "B", tags: ["CLI"], hidden: true, featured: false, order: 9 },
        ],
      ],
    ]);
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("starts at 0 in an empty list", async () => {
    rows.mockResolvedValue([]);
    await addProjects({ projects: [one("a")] });
    expect(values.mock.calls[0]![0]).toMatchObject([{ order: 0 }]);
  });

  it("skips what was added meanwhile, in any spelling", async () => {
    const result = await addProjects({ projects: [one("Siphon"), one("b")] });
    expect(result).toEqual({ ok: true, count: 1 });
    expect(values.mock.calls[0]![0]).toMatchObject([{ repo: "b", order: 8 }]);
    values.mockClear();
    expect(await addProjects({ projects: [one("siphon")] })).toEqual({ ok: true, count: 0 });
    expect(values).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty title", [one("a", { title: "  " })]],
    ["a link as a name", [one("https://github.com/a/b")]],
    ["nothing", []],
    ["more than 100", Array.from({ length: 101 }, (_, i) => one(`r${i}`))],
    ["too many tags", [one("a", { tags: ["1", "2", "3", "4", "5", "6"] })]],
  ])("refuses %s", async (_, projects) => {
    expect(await addProjects({ projects })).toMatchObject({ ok: false, kind: "invalid" });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("fillEmptyTags", () => {
  it("needs an admin", async () => {
    mockAuth.mockResolvedValue(null);
    const result = await fillEmptyTags({ projects: [{ repo: "a", tags: ["CLI"] }] });
    expect(result).toMatchObject({ ok: false, kind: "signed-out" });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("writes only tags, and counts only the rows that were still empty", async () => {
    returning.mockResolvedValueOnce([{ id: 1 }]).mockResolvedValueOnce([]);
    const projects = [
      { repo: "a", tags: ["CLI"], title: "x" },
      { repo: "b", tags: ["Go"] },
    ];
    expect(await fillEmptyTags({ projects })).toEqual({ ok: true, count: 1 });
    expect(set.mock.calls).toEqual([[{ tags: ["CLI"] }], [{ tags: ["Go"] }]]);
  });
});
