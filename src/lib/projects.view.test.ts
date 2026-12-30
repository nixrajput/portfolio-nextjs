// @vitest-environment node
import { expect, test, vi } from "vitest";

vi.mock("@/db/client", () => ({ db: {} }));

import { viewOf, type MergedProject } from "./projects";

const project = (over: Partial<MergedProject> = {}): MergedProject => ({
  id: 4,
  repo: "siphon",
  title: "Siphon",
  customBlurb: null,
  tags: [],
  featured: true,
  order: 0,
  hidden: false,
  stars: null,
  forks: null,
  language: null,
  description: null,
  homepage: null,
  htmlUrl: null,
  coverImage: null,
  screenshots: [],
  kind: null,
  art: null,
  artSvg: '<svg viewBox="0 0 1 1"><g id="a"></g></svg>',
  readmeExcerpt: null,
  ...over,
});

test("a top pick carries its drawing, with a mark of its own", async () => {
  const view = await viewOf(project());
  expect(view.picture).toEqual({ type: "svg", svg: expect.stringContaining('id="p4-a"') });
  expect(view).not.toHaveProperty("artSvg");
});

test("two projects of one kind share no id", async () => {
  const kind = { artSvg: null, kind: "cli" };
  const [a, b] = await Promise.all([viewOf(project(kind)), viewOf(project({ ...kind, id: 5 }))]);
  const ids = (v: typeof a) =>
    v.picture.type === "svg" ? [...v.picture.svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]) : [];
  expect(ids(a).length).toBeGreaterThan(0);
  expect(ids(a).filter((id) => ids(b).includes(id))).toEqual([]);
});

test("a list project carries no drawing text", async () => {
  expect((await viewOf(project({ featured: false }))).picture).toEqual({ type: "later" });
  expect(JSON.stringify(await viewOf(project({ featured: false })))).not.toContain("<svg");
});

test("a cover wins, and no drawing gives the plain tile", async () => {
  expect((await viewOf(project({ coverImage: "/c.png" }))).picture).toEqual({
    type: "cover",
    src: "/c.png",
  });
  expect((await viewOf(project({ artSvg: null, title: "x", repo: "x" }))).picture).toEqual({
    type: "plain",
  });
});
