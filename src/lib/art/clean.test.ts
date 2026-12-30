import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { cleanSvg, SvgError } from "./clean";

const wrap = (inside: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">${inside}</svg>`;
const shape = "<circle r='3'/>";
const markOf = (svg: string) => /^<svg [^>]*class="(s[0-9a-f]{8})[ "]/.exec(svg)![1]!;
/** The cleaned text without the prefix and the scope, to compare it with the original. */
const plain = (svg: string) => {
  const mark = markOf(svg);
  return svg
    .replaceAll(`:where(.${mark},.${mark} *)`, "")
    .replaceAll(`${mark}-`, "")
    .replace(`class="${mark} `, 'class="')
    .replace(` class="${mark}"`, "");
};
/** What a browser builds from the cleaned text when it stands inline in a page. */
const inline = (svg: string) => {
  const page = document.createElement("div");
  page.innerHTML = svg;
  return page;
};

test.each([
  ["<script>alert(1)</script>", /script/i],
  ['<rect onload="alert(1)" width="4" height="4"/>', /onload/i],
  ['<a href="javascript:alert(1)"><rect/></a>', /javascript:/i],
  ["<foreignObject><iframe src='https://x.test'/></foreignObject>", /foreignObject|iframe/i],
  ['<image href="https://x.test/a.png"/>', /x\.test/],
  ['<use href="https://x.test/a.svg#b"/>', /x\.test/],
  ['<set attributeName="href" to="javascript:alert(1)"/>', /javascript:/i],
  ['<animate attributeName="href" values="javascript:alert(1)"/>', /javascript:/i],
  ['<animateTransform attributeName="href" values="javascript:alert(1)"/>', /javascript:/i],
  ['<image xlink:href="data:image/svg+xml,%3Csvg onload=alert(1)%3E"/>', /data:/i],
  ['<filter id="f"><feImage href="https://x.test/a.png"/></filter>', /x\.test|feImage/i],
  ['<linearGradient id="g" xlink:href="https://x.test/a.svg#b"/>', /x\.test/],
  ['<linearGradient id="g" href="data:image/svg+xml,x"/>', /data:/i],
  ['<g><svg viewBox="0 0 1 1"><script>alert(1)</script></svg></g>', /script/i],
  ['<x:script xmlns:x="http://www.w3.org/1999/xhtml">alert(1)</x:script>', /script/i],
  ['<rect tabindex="0" autofocus="" onfocus="alert(1)"/>', /tabindex|focus/i],
  ['<rect data-do="delete"/>', /data-do/],
])("removes %s", (inside, bad) => {
  const svg = cleanSvg(wrap(inside + shape));
  expect(svg).not.toMatch(bad);
  expect(svg).toContain("<circle");
});

test.each([
  "<style>@import 'https://x.test/a.css';</style>",
  "<style>.a{fill:url(https://x.test/a)}</style>",
  "<style>.a{fill:u\\72l(//x.test/a)}</style>",
  "<style>.a{fill:url('//x.test/a')}</style>",
  "<style>.a{fill:URL( //x.test/a )}</style>",
  "<style>.a{fill:url(/a.svg#b)}</style>",
  "<style>.a{fill:url(data:image/svg+xml,x)}</style>",
  "<style>.a{fill:&#117;rl(//x.test/a)}</style>",
  "<style><![CDATA[.a{fill:url(//x.test/a)}]]></style>",
  "<style>.a{background:image-set('https://x.test/a' 1x)}</style>",
  "<style>.a{background:src('https://x.test/a')}</style>",
  "<style>.a{width:expression(alert(1))}</style>",
  "<style>@font-face{font-family:x;src:url(https://x.test/a)}</style>",
  "<style>@namespace 'https://x.test/a';</style>",
  "<style>.a{--x:url(https://x.test/a);fill:var(--x)}</style>",
  "<style>.a{fill:red}/*</style><style>*/.b{fill:url(//x.test/a)}</style>",
  "<style>.a{x:'/*'}.b{fill:url(//x.test/a)}/*'*/</style>",
  '<rect style="fill:url(https://x.test/a)"/>',
  '<rect style="fill:u\\72l(https://x.test/a)"/>',
  '<rect fill="url(https://x.test/a)"/>',
  '<rect fill="u\\72l(https://x.test/a)"/>',
  '<rect mask="url(//x.test/a#b)"/>',
])("refuses an outside address in a style: %s", (inside) =>
  expect(() => cleanSvg(wrap(inside + shape))).toThrow(SvgError),
);

test.each([
  ["a tag", "<style>.a{fill:red}&lt;/style>&lt;img src=x onerror=alert(1)></style>"],
  ["a parenthesis that stays open", "<style>.a{fill:rgb(}body{display:none}</style>"],
  ["a brace that stays open", "<style>.a{fill:red</style>"],
  ["a string that stays open", "<style>.a{x:'}\nbody{display:none}</style>"],
  ["a rule in a rule", "<style>.a{fill:red;body &{display:none}}</style>"],
  ["an unknown at-rule", "<style>@property --brand-deep{syntax:'*'}</style>"],
  ["a pseudo-element", "<style>.a::before{content:'x'}</style>"],
])("refuses a style with %s", (_, inside) =>
  expect(() => cleanSvg(wrap(inside + shape))).toThrow(SvgError),
);

test("keeps gradients, clip paths, classes, keyframes and url(#id)", () => {
  const siphon = readFileSync("src/lib/art/__fixtures__/siphon.svg", "utf8");
  const tight = (s: string) => s.replace(/\s+/g, "");
  expect(tight(plain(cleanSvg(siphon)))).toBe(tight(siphon));
});

test("gives ids, classes and keyframes a prefix of their own", () => {
  const drawing = (color: string) =>
    cleanSvg(
      wrap(
        `<style>.a{fill:url(#a);animation:move 2s}#a{opacity:1}@keyframes move{to{opacity:0}}</style>` +
          `<linearGradient id="a"/><linearGradient id="b" href="#a"/>` +
          `<rect class="a" fill="url('#a')" style="fill:url(#a);animation-name:move" color="${color}"/>`,
      ),
    );
  const one = drawing("red");
  const two = drawing("blue");
  const [a, b] = [markOf(one), markOf(two)];
  expect(a).not.toBe(b);
  for (const [svg, mark] of [
    [one, a],
    [two, b],
  ] as const) {
    expect([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])).toEqual([
      `${mark}-a`,
      `${mark}-b`,
    ]);
    expect(svg).toContain(`href="#${mark}-a"`);
    expect(svg).toContain(`fill="url(#${mark}-a)"`);
    expect(svg).toContain(`style="fill:url(#${mark}-a);animation-name:${mark}-move"`);
    expect(svg).toContain(`{fill:url(#${mark}-a);animation:${mark}-move 2s}`);
    expect(svg).toContain(`@keyframes ${mark}-move{`);
  }
});

test("keeps a local use, because drawing programs write a clip path with it", () => {
  const svg = cleanSvg(
    wrap(
      `<defs><rect id="a" width="9" height="9"/></defs><clipPath id="b"><use xlink:href="#a"/></clipPath>`,
    ),
  );
  expect(svg).toContain(`<use href="#${markOf(svg)}-a"/>`);
});

test.each([
  ["itself", `<g id="a"><use href="#a"/></g>`],
  ["a circle of two", `<g id="a"><use href="#b"/></g><g id="b"><use href="#a"/></g>`],
  [
    "a chain that doubles 20 times",
    Array.from(
      { length: 20 },
      (_, i) => `<g id="a${i + 1}"><use href="#a${i}"/><use href="#a${i}"/></g>`,
    ).join(""),
  ],
])("refuses a use of %s", (_, inside) =>
  expect(() => cleanSvg(wrap(`<rect id="a0"/>${inside}`))).toThrow(
    "This SVG has too many parts. Choose a simpler one.",
  ),
);

describe("a style stays inside its own drawing", () => {
  test("rules for the page and for other drawings match nothing outside", () => {
    const svg = cleanSvg(
      wrap(
        "<style>body,.other,:root{display:none}*{opacity:.5}circle{fill:red}:not(.a){fill:red}</style>" +
          shape,
      ),
    );
    const page = document.createElement("div");
    page.innerHTML = `<p class="other"></p><svg><circle/></svg>${svg}`;
    const selectors = [...svg.matchAll(/[>}]([^{}<>]+)\{/g)].map((m) => m[1]!);
    expect(selectors.length).toBeGreaterThanOrEqual(4);
    const own = page.lastElementChild!;
    for (const selector of selectors)
      for (const hit of page.querySelectorAll(selector)) expect(own.contains(hit)).toBe(true);
    expect(page.querySelectorAll(selectors[1]!).length).toBeGreaterThan(0);
  });

  test("keeps the class play of the page", () => {
    const svg = cleanSvg(wrap(`<style>.play .a{opacity:0}</style><circle class="a play" r="3"/>`));
    const mark = markOf(svg);
    expect(svg).toContain(`.play .${mark}-a:where(`);
    expect(svg).toContain(`class="${mark}-a ${mark}-play"`);
  });

  test("cannot lay the drawing over the page", () => {
    const svg = cleanSvg(wrap(`<g style="position:fixed;fill:red">${shape}</g>`));
    expect(svg).not.toMatch(/position/);
    expect(svg).toContain("fill:red");
  });
});

test("cleaning twice changes nothing, so a saved drawing keeps its text", () => {
  const once = cleanSvg(
    wrap(
      `<style>.a>.b,rect{fill:url(#g)}@media (prefers-reduced-motion:no-preference){.play .a{animation:m 1s}}@keyframes m{0%,50%{opacity:0}to{opacity:1}}</style>` +
        `<linearGradient id="g"/><g class="a"><rect class="b"/></g><text>a &amp; b &lt; c</text>`,
    ),
  );
  expect(cleanSvg(once)).toBe(once);
});

test("a file cannot take the prefix of another drawing", () => {
  const other = cleanSvg(wrap(`<linearGradient id="g"/><rect fill="url(#g)"/>`));
  const mark = markOf(other);
  const forged = cleanSvg(
    `<svg viewBox="0 0 1 1" class="${mark}"><linearGradient id="${mark}-g"/><rect class="x"/></svg>`,
  );
  expect(forged).not.toContain(mark);
});

test.each([
  [
    "style with an escaped tag",
    `<svg viewBox="0 0 1 1"><style>&lt;img src=x onerror=alert(1)&gt;</style>${shape}</svg>`,
  ],
  [
    "math and style",
    `<svg viewBox="0 0 1 1"><math><mtext><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">${shape}</svg>`,
  ],
  [
    "title as an integration point",
    `<svg viewBox="0 0 1 1"><title><style><img src=x onerror=alert(1)></style></title>${shape}</svg>`,
  ],
  [
    "desc with a form",
    `<svg viewBox="0 0 1 1"><desc><form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)></desc>${shape}</svg>`,
  ],
  ["a breakout tag", `<svg viewBox="0 0 1 1">${shape}<p><img src=x onerror=alert(1)></p></svg>`],
  [
    "an attribute that closes the svg",
    `<svg viewBox="0 0 1 1"><g id="</svg><img src=x onerror=alert(1)>">${shape}</g></svg>`,
  ],
  [
    "entities of a DOCTYPE",
    `<!DOCTYPE svg [<!ENTITY x "<script>alert(1)</script>">]><svg viewBox="0 0 1 1"><text>&x;</text>${shape}</svg>`,
  ],
  ["text after the drawing", `<svg viewBox="0 0 1 1">${shape}</svg><img src=x onerror=alert(1)>`],
])("leaves only drawing parts: %s", (_, text) => {
  let svg = "";
  try {
    svg = cleanSvg(text);
  } catch (e) {
    expect(e).toBeInstanceOf(SvgError);
    return;
  }
  const page = inline(svg);
  expect(page.childNodes).toHaveLength(1);
  for (const el of page.querySelectorAll("*")) {
    expect(el.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(el.localName).not.toMatch(/script|img|foreignObject|title|desc/i);
    for (const { name } of el.attributes) expect(name).not.toMatch(/^on/i);
  }
});

test("the text is well-formed XML too, because icons are stored as files", () => {
  const svg = cleanSvg(
    `<?xml version="1.0"?><!-- made by hand --><!DOCTYPE svg><svg xmlns:xlink="http://www.w3.org/1999/xlink" width="9" height="9" viewBox="0 0 9 9"><linearGradient id="a"/><linearGradient id="b" xlink:href="#a"/><text>a&nbsp;&lt; b</text></svg>`,
  );
  const file = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(file.querySelector("parsererror")).toBeNull();
  expect(file.documentElement.namespaceURI).toBe("http://www.w3.org/2000/svg");
  expect(svg).toContain(` href="#${markOf(svg)}-a"`);
});

test("refuses more than 50 KB, text that is not SVG, and an SVG without viewBox", () => {
  expect(() => cleanSvg(wrap(shape + " ".repeat(50 * 1024)))).toThrow(
    "This SVG has 51 KB. Choose one up to 50 KB.",
  );
  for (const text of [
    "",
    "hello",
    "<p>hello</p>",
    '{"a":1}',
    "\u0089PNG",
    "<svgx viewBox='0 0 1 1'/>",
  ])
    expect(() => cleanSvg(text)).toThrow("We couldn't read this SVG. Choose another file.");
  for (const box of ["", 'viewBox=""', 'viewBox="0 0 0 9"', 'viewBox="a b c d"'])
    expect(() => cleanSvg(`<svg ${box}>${shape}</svg>`)).toThrow(/viewBox/);
  expect(() => cleanSvg(wrap('<image href="a.png"/>'))).toThrow(SvgError);
});

test.each([
  ["deep groups", "<g>".repeat(7_000) + "</g>".repeat(7_000)],
  ["open groups", "<g>".repeat(16_000)],
  ["deep groups with wrong end tags", "<g>".repeat(8_000) + "</x>".repeat(6_000)],
  ["many attributes", `<g ${Array.from({ length: 4_500 }, (_, i) => `a${i}="1"`).join(" ")}/>`],
  [
    "almost too many attributes",
    `<g ${Array.from({ length: 99 }, (_, i) => `aria-a${i}="1"`).join(" ")}/>`.repeat(35),
  ],
  ["many empty tags", "<g/>".repeat(12_000)],
  ["many names", Array.from({ length: 990 }, (_, i) => `<g id="a${i}" class="b"/>`).join("")],
  ["wide and deep", ("<g>".repeat(60) + "</g>".repeat(60)).repeat(110)],
  ["almost too wide and deep", ("<g>".repeat(60) + "</g>".repeat(60)).repeat(16)],
  [
    "almost too many parts",
    `<style>${".b{fill:red}".repeat(700)}</style>` + `<g class="b c d"/>`.repeat(990),
  ],
  ["empty HTML tags", `<foreignObject>${"<div/>".repeat(8_000)}</foreignObject>`],
  ["an open tag", `<g${" ".repeat(49_000)}`],
  ["open markup comments", "<!--".repeat(12_000)],
  ["open comments", `<style>${"/*".repeat(24_000)}</style>`],
  ["open quotes", `<style>${"'\n".repeat(24_000)}</style>`],
  ["open functions", `<style>.a{x:${"a(".repeat(24_000)}}</style>`],
  ["open braces", `<style>${"@media{".repeat(7_000)}</style>`],
  ["long words", `<style>${"a".repeat(49_000)}</style>`],
  ["spaces", `<style>.a{x:url(${" ".repeat(49_000)}</style>`],
  ["many rules", `<style>${".a{}".repeat(12_000)}</style>`],
  [
    "many keyframes",
    `<style>${Array.from({ length: 2_000 }, (_, i) => `@keyframes k${i}{}`).join("")}</style>`,
  ],
])("does not take long: %s", (_, inside) => {
  const start = performance.now();
  try {
    cleanSvg(wrap(inside + shape));
  } catch (e) {
    expect(e).toBeInstanceOf(SvgError);
  }
  expect(performance.now() - start).toBeLessThan(2_000);
});
