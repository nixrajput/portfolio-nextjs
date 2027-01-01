// @vitest-environment node
import { expect, test, vi } from "vitest";

const { rows } = vi.hoisted(() => ({ rows: vi.fn() }));
vi.mock("@/db/client", () => ({
  db: { select: () => ({ from: () => ({ leftJoin: () => ({ orderBy: rows }) }) }) },
}));

import { getAdminProjects } from "./admin-projects";

const project = {
  id: 7,
  repo: "siphon",
  title: "Siphon",
  customBlurb: null,
  tags: [],
  featured: false,
  order: 0,
  hidden: true,
  coverImage: null,
  screenshots: [],
  kind: null,
  art: null,
  artSvg: '<svg viewBox="0 0 1 1"><g id="a"></g></svg>',
};

test("hidden projects come too, and the text of an upload only as the picture", async () => {
  rows.mockResolvedValue([{ projects: project, github_cache: null }]);
  const [one] = await getAdminProjects();
  expect(one).toMatchObject({ hidden: true, uploaded: true, own: true, stars: null });
  expect(one).not.toHaveProperty("artSvg");
  expect(one!.picture).toMatchObject({ type: "svg", svg: expect.stringContaining('id="p7-a"') });
});

test("the drawing named after the repository counts as an own picture, a guessed kind does not", async () => {
  const bare = { ...project, artSvg: null };
  rows.mockResolvedValue([
    { projects: bare, github_cache: null },
    { projects: { ...bare, repo: "zz-cli" }, github_cache: null },
  ]);
  const [same, guessed] = await getAdminProjects();
  expect(same).toMatchObject({ own: true, art: null });
  expect(same!.picture).toMatchObject({ svg: expect.stringContaining("siphon-art") });
  expect(guessed).toMatchObject({ own: false, picture: { type: "svg" } });
});

test("a cover wins, and his own text wins over the one of GitHub", async () => {
  const cache = { stars: 3, forks: 1, language: "Rust", description: "From GitHub", homepage: "" };
  const own = { ...project, coverImage: "https://nixrajput.com/a.png", customBlurb: "Mine" };
  rows.mockResolvedValue([{ projects: own, github_cache: cache }]);
  const [one] = await getAdminProjects();
  expect(one!.picture).toEqual({ type: "cover", src: "https://nixrajput.com/a.png" });
  expect(one).toMatchObject({ description: "Mine", about: "From GitHub", language: "Rust" });
});
