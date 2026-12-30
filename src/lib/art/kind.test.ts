import { describe, expect, test, vi } from "vitest";
import { apart, fillIn, kindOf, type ArtSource } from "./kind";

// Client components import this module, so zod must not come with it.
vi.mock("zod", () => {
  throw new Error("kind.ts must not load zod");
});

const project = (over: Partial<ArtSource> = {}): ArtSource => ({
  repo: "zz-repo",
  title: "Zz",
  language: null,
  description: null,
  tags: [],
  homepage: null,
  coverImage: null,
  kind: null,
  art: null,
  artSvg: null,
  ...over,
});

describe("kindOf", () => {
  test.each([
    [{ description: "A card for your profile README" }, "card"],
    [{ description: "Back up your database" }, "database"],
    [{ description: "A REST API for shops" }, "api"],
    [{ tags: ["Tkinter"] }, "desktop"],
    [{ description: "An Android app" }, "mobile"],
    [{ homepage: "https://pub.dev/packages/x" }, "package"],
    [{ tags: ["Flutter"] }, "mobile"],
    [{ language: "Shell" }, "cli"],
    [{ homepage: "https://x.example" }, "web"],
    [{}, null],
  ])("guesses from %o", (over, want) => expect(kindOf(project(over))).toBe(want));

  test("a picked kind wins over the guess, and an unknown one is no kind", () => {
    expect(kindOf(project({ kind: "cli", description: "An Android app" }))).toBe("cli");
    expect(kindOf(project({ kind: "zz", description: "An Android app" }))).toBeNull();
    expect(kindOf(project({ kind: "", description: "An Android app" }))).toBeNull();
  });
});

const slot = (size: number, room: number) =>
  `<svg><text x="1" style="font-size:${size}px" data-room="${room}" class="a">{{name}}</text>` +
  `<g data-if="language"><text style="font-size:14px" data-room="90">{{language}}</text></g></svg>`;

describe("fillIn", () => {
  test("a short name keeps its size", () => {
    expect(fillIn(slot(19, 300), "siphon", "Rust")).toContain(
      'style="font-size:19.0px" class="a">siphon</text>',
    );
  });

  test("a long name fits into the drawing by kind", () => {
    const [, size, text] = /font-size:([\d.]+)px[^>]*>([^<]*)/.exec(
      fillIn(slot(23, 214), "github-readme-streak-stats", null),
    )!;
    expect(Number(size)).toBeGreaterThanOrEqual(11);
    expect(text!.length * 0.61 * Number(size)).toBeLessThanOrEqual(214.5);
    expect(fillIn(slot(19, 90), "a-very-long-repository-name", null)).toMatch(
      /font-size:11\.0px[^>]*>a-very-long-…</,
    );
  });

  test("a cut never splits a character", () => {
    const out = fillIn(slot(19, 40), "ab😀cd😀ef", null);
    expect(out).not.toMatch(/\p{Surrogate}/u);
  });

  test("a name with < and & is escaped", () => {
    expect(fillIn(slot(19, 300), '<a&"b">', "C#")).toContain(">&lt;a&amp;&quot;b&quot;&gt;</text>");
  });

  test("without a language its part goes away", () => {
    const out = fillIn(slot(19, 300), "x", null);
    expect(out).not.toContain("data-if");
    expect(out).not.toContain("{{");
  });
});

test("apart marks every id and every link to it, and no colour", () => {
  const svg =
    '<svg><style type="text/css">#g{fill:#fff}@media (x){.a #g,#h:hover{fill:url(#g)}}</style>' +
    '<g id="g" data-id="g"><use href="#g"/><use xlink:href="#h"/><rect fill="url(#g)"/></g>' +
    '<text>#g id="g"</text></svg>';
  expect(apart(svg, "m-")).toBe(
    '<svg><style type="text/css">#m-g{fill:#fff}@media (x){.a #m-g,#m-h:hover{fill:url(#m-g)}}</style>' +
      '<g id="m-g" data-id="g"><use href="#m-g"/><use xlink:href="#m-h"/><rect fill="url(#m-g)"/></g>' +
      '<text>#g id="g"</text></svg>',
  );
});
