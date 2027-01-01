import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { ART_KINDS } from "@/lib/schemas";
import { apart, type ArtSource } from "./kind";
import { artList, artMarkup } from "./read";

const dir = join(process.cwd(), "public/art");
const read = (sub: string, prefix: string) =>
  readdirSync(join(dir, sub))
    .filter((f) => f.endsWith(".svg"))
    .map((f) => [prefix + f.slice(0, -4), readFileSync(join(dir, sub, f), "utf-8")] as const);
const files = [...read("", ""), ...read("kinds", "kind-")];

test("there are 22 drawings and one for each kind", () => {
  expect(read("", "")).toHaveLength(22);
  expect(read("kinds", "").map(([k]) => k)).toEqual([...ART_KINDS].sort());
});

test.each(files)("%s follows the rules of the README", (file, svg) => {
  expect(Buffer.byteLength(svg)).toBeLessThanOrEqual(12 * 1024);
  expect(svg).toContain('viewBox="0 0 400 260"');
  expect(svg).toMatch(/aria-hidden="true"/);
  expect(svg.replace("http://www.w3.org/2000/svg", "")).not.toMatch(
    /https?:|<script|<image|@import/,
  );
  for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) expect(id.startsWith(file)).toBe(true);
  for (const [, names] of svg.matchAll(/ class="([^"]+)"/g))
    for (const name of names!.split(" ")) expect(name.startsWith(file), name).toBe(true);
  for (const [, name] of svg.matchAll(/@keyframes ([\w-]+)/g))
    expect(name!.startsWith(file), name).toBe(true);
});

test.each(files)("%s stays well formed and linked with a mark", (_, svg) => {
  const parse = (text: string) => new DOMParser().parseFromString(text, "image/svg+xml");
  const copy = parse(apart(svg, "m-"));
  expect(copy.querySelector("parsererror")).toBeNull();
  const links = [...copy.documentElement.outerHTML.matchAll(/url\(["']?#([\w-]+)/g)];
  for (const [, id] of links) expect(copy.querySelector(`#${id}`), id).not.toBeNull();
  const words = (doc: Document) => [...doc.querySelectorAll("text")].map((t) => t.textContent);
  expect(words(copy)).toEqual(words(parse(svg)));
});

const project = (over: Partial<ArtSource> = {}): ArtSource => ({
  repo: "github-readme-streak-stats",
  title: "Streak <Stats> & more",
  language: "PHP",
  description: null,
  tags: [],
  homepage: null,
  coverImage: null,
  kind: null,
  art: null,
  artSvg: null,
  ...over,
});

describe("artMarkup", () => {
  const uploaded = '<svg class="s0"><rect id="s0-a"/></svg>';

  test("artList names the drawings without the ending", async () => {
    const list = await artList();
    expect(list).toHaveLength(22);
    expect(list).toContain("siphon");
    expect(list).not.toContain("kinds");
  });

  test("own art wins over a kind, a cover wins over both, an unknown kind gives the plain tile", async () => {
    expect(await artMarkup(project({ art: "siphon", kind: "web" }))).toContain(
      'class="siphon-art"',
    );
    expect(await artMarkup(project({ artSvg: uploaded, art: "siphon", kind: "web" }), "")).toBe(
      uploaded,
    );
    expect(
      await artMarkup(project({ artSvg: uploaded, coverImage: "https://x/y.png" })),
    ).toBeNull();
    expect(await artMarkup(project({ kind: "zz", homepage: "https://x.example" }))).toBeNull();
  });

  test("the drawing named after the repository comes after a picked kind and before a guess", async () => {
    const same = { repo: "siphon", description: "A package for Dart" };
    expect(await artMarkup(project(same))).toContain('class="siphon-art"');
    expect(await artMarkup(project({ ...same, art: "gone" }))).toContain('class="siphon-art"');
    expect(await artMarkup(project({ ...same, art: "mcp-vitest" }))).toContain(
      'class="mcp-vitest-art"',
    );
    expect(await artMarkup(project({ ...same, kind: "web" }))).toContain('class="kind-web-art"');
    expect(await artMarkup(project({ ...same, artSvg: uploaded }), "")).toBe(uploaded);
    expect(await artMarkup(project({ ...same, coverImage: "https://x/y.png" }))).toBeNull();
    for (const repo of ["kinds", "README", "constructor"])
      expect(await artMarkup(project({ ...same, repo }))).toContain('class="kind-package-art"');
  });

  test("an art name that is no file falls back to the kind", async () => {
    for (const art of ["gone", "../skills/x", "kinds/web"])
      expect(await artMarkup(project({ art, kind: "web" }))).toContain('class="kind-web-art"');
  });

  test("a drawing by kind carries the repo or the title, and the language", async () => {
    const cli = await artMarkup(project({ kind: "cli" }));
    expect(cli).toContain(">github-readme-streak-stats</text>");
    expect(cli).toContain(">PHP</text>");
    expect(await artMarkup(project({ kind: "web" }))).toContain(
      ">Streak &lt;Stats&gt; &amp; more<",
    );
  });

  test.each(ART_KINDS)("the drawing of kind %s is filled and well formed", async (kind) => {
    for (const language of ["Rust", null]) {
      const svg = (await artMarkup(project({ kind, language })))!;
      expect(svg).not.toContain("{{");
      const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
      expect(doc.querySelector("parsererror")).toBeNull();
    }
  });

  test("two projects share no id, also when the caller gives no mark", async () => {
    const same = [{ kind: "cli" }, { art: "siphon" }, { artSvg: uploaded }];
    for (const over of same) {
      const ids = async (repo: string) =>
        [...(await artMarkup(project({ ...over, repo })))!.matchAll(/ id="([^"]+)"/g)].map(
          (m) => m[1]!,
        );
      const [one, two] = [await ids("1.first"), await ids("second")];
      expect(one.length).toBeGreaterThan(0);
      expect(one.filter((id) => two.includes(id))).toEqual([]);
      // A CSS id selector cannot start with a digit.
      for (const id of one) expect(id).toMatch(/^[a-z]/i);
    }
  });

  test("the same drawing twice on a page has different ids", async () => {
    const ids = async (mark: string) =>
      [...(await artMarkup(project({ art: "siphon" }), mark))!.matchAll(/ id="([^"]+)"/g)].map(
        (m) => m[1],
      );
    const [one, two] = [await ids("a-"), await ids("b-")];
    expect(one.length).toBeGreaterThan(0);
    expect(one.filter((id) => two.includes(id))).toEqual([]);
  });
});

// Lightning CSS turns a shorthand without a name into "animation: none" and drops the time.
test("art.css writes the time of an animation as longhands", () => {
  const css = readFileSync(join(process.cwd(), "src/styles/art.css"), "utf-8");
  expect(css).not.toMatch(/\banimation:(?!\s*none)/);
});
