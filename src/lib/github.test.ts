import { afterEach, describe, expect, it, vi } from "vitest";
import { getReadme, getRepo, getUserStats, listPublicRepos } from "./github";

const repoFixture = {
  name: "siphon",
  full_name: "nixrajput/siphon",
  html_url: "https://github.com/nixrajput/siphon",
  description: "A thing",
  homepage: "https://siphon.dev",
  language: "TypeScript",
  stargazers_count: 42,
  forks_count: 7,
  open_issues_count: 1,
  topics: ["cli"],
  fork: false,
  archived: false,
  pushed_at: "2026-01-01T00:00:00Z",
};

afterEach(() => vi.restoreAllMocks());

describe("getRepo", () => {
  it("returns a validated repo on 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(repoFixture), { status: 200 })),
    );
    const repo = await getRepo("nixrajput/siphon");
    expect(repo?.stargazers_count).toBe(42);
  });

  it("returns null on 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Not Found", { status: 404 })),
    );
    expect(await getRepo("nixrajput/missing")).toBeNull();
  });

  it("throws on schema mismatch", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ name: 1 }), { status: 200 })),
    );
    await expect(getRepo("nixrajput/bad")).rejects.toThrow();
  });
});

describe("listPublicRepos", () => {
  it("returns only what is marked as public", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              { ...repoFixture, private: false },
              { ...repoFixture, private: true },
              repoFixture,
            ]),
            { status: 200 },
          ),
      ),
    );
    const repos = await listPublicRepos("nixrajput");
    expect(repos).toHaveLength(1);
  });
});

it("the list for the admin panel is fresh each time, and no page may use it", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response("[]"));
  vi.stubGlobal("fetch", fetch);
  await listPublicRepos("a");
  expect(fetch.mock.calls[0]![1]).toMatchObject({ cache: "no-store" });
});

describe("getUserStats", () => {
  const statsResponse = {
    data: {
      user: {
        followers: { totalCount: 112 },
        repositories: {
          totalCount: 61,
          nodes: [{ stargazerCount: 500 }, { stargazerCount: 115 }],
        },
        contributionsCollection: { contributionYears: [2026, 2020, 2015, 2018] },
      },
    },
  };

  it("sums stars and picks the earliest contribution year", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(statsResponse), { status: 200 })),
    );
    const stats = await getUserStats("nixrajput");
    expect(stats).toEqual({
      followers: 112,
      publicRepos: 61,
      totalStars: 615,
      firstContributionYear: 2015,
    });
  });

  it("returns null when the user is absent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ data: { user: null } }), { status: 200 })),
    );
    expect(await getUserStats("ghost")).toBeNull();
  });

  it("throws on a non-ok response so the caller can fall back", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 401 })),
    );
    await expect(getUserStats("nixrajput")).rejects.toThrow();
  });
});

describe("how long Next may keep an answer", () => {
  it("is never shorter than the 12 hours of the home page", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    await Promise.allSettled([getRepo("a/b"), getReadme("a/b"), getUserStats("a")]);
    expect(fetch.mock.calls.map(([, init]) => init?.next?.revalidate)).toEqual(
      Array(3).fill(43200),
    );
  });
});
