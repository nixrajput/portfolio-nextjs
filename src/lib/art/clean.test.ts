import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { cleanSvg, SvgError } from "./clean";

// No real text is known that reads differently the last time, so DOMPurify is made to do it.
const lastRead = vi.hoisted(() => ({ changes: false, count: 0 }));
vi.mock("dompurify", async (original) => {
  const { default: DOMPurify } = await original<typeof import("dompurify")>();
  return {
    default: (window: Parameters<typeof DOMPurify>[0]) => {
      const purify = DOMPurify(window);
      const sanitize = purify.sanitize.bind(purify) as unknown as (
        ...args: unknown[]
      ) => HTMLElement;
      return {
        sanitize: (...args: unknown[]) => {
          const body = sanitize(...args);
          if (lastRead.changes && ++lastRead.count === 3)
            body.firstElementChild!.setAttribute("lang", "x");
          return body;
        },
      };
    },
  };
});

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

/** Six levels, each with four shapes that use the level before it. */
const chain = (level: (id: string, use: string) => string, rule = "") =>
  `<style>${rule}</style>` +
  Array.from({ length: 6 }, (_, i) => level(`c${i + 1}`, `c${i}`)).join("") +
  `<rect class="top" mask="url(#c6)" width="9" height="9"/>`;
const four = (attributes: string) => `<rect width="9" height="9" ${attributes}/>`.repeat(4);

test.each([
  ["masks", chain((id, use) => `<mask id="${id}">${four(`mask="url(#${use})"`)}</mask>`)],
  [
    "patterns",
    chain((id, use) => `<pattern id="${id}">${four(`fill="url(#${use})"`)}</pattern>`).replace(
      'mask="url(#c6)"',
      'stroke="url(#c6)"',
    ),
  ],
  [
    "clip paths",
    chain((id, use) => `<clipPath id="${id}">${four(`clip-path="url(#${use})"`)}</clipPath>`),
  ],
  [
    "markers",
    chain(
      (id, use) =>
        `<marker id="${id}">${`<path d="M0 0h9" marker-end="url(#${use})"/>`.repeat(4)}</marker>`,
    ),
  ],
  [
    "filters in masks",
    chain(
      (id, use) =>
        `<filter id="f"/><mask id="${id}">${four(`filter="url(#f)" mask="url(#${use})"`)}</mask>`,
    ),
  ],
  [
    "masks in a style",
    chain((id, use) => `<mask id="${id}">${four(`style="mask:url(#${use})"`)}</mask>`),
  ],
  [
    "masks in a rule",
    chain(
      (id, use) => `<mask id="${id}">${four(`class="${use}"`)}</mask>`,
      [0, 1, 2, 3, 4, 5].map((i) => `svg:hover .c${i}{mask:url(#c${i})}`).join(""),
    ),
  ],
  [
    "a fill that many shapes inherit",
    `<pattern id="a"><g fill="url(#b)">${"<path d='M0 0h9v9'/>".repeat(60)}</g></pattern><pattern id="b">${"<path d='M0 0h9v9'/>".repeat(60)}</pattern><rect fill="url(#a)"/>`,
  ],
  [
    "a fill that the shapes of a mask inherit from outside",
    `<g fill="url(#b)"><mask id="a">${"<path d='M0 0h9v9'/>".repeat(60)}</mask></g><pattern id="b">${"<path d='M0 0h9v9'/>".repeat(60)}</pattern><rect mask="url(#a)"/>`,
  ],
  [
    "a fill that the parts of a marker take from the path",
    `<pattern id="a">${"<path d='M0 0h9v9'/>".repeat(60)}</pattern><marker id="b">${"<path d='M0 0h9v9' fill='context-fill'/>".repeat(60)}</marker><path d="M0 0h9" fill="url(#a)" marker-end="url(#b)"/>`,
  ],
  [
    "patterns in letters, because each letter paints its fill again",
    chain(
      (id, use) => `<pattern id="${id}"><text fill="url(#${use})">MWMW</text></pattern>`,
    ).replace("mask=", "fill="),
  ],
  ["a mask of itself", `<mask id="a"><rect mask="url(#a)"/></mask><rect mask="url(#a)"/>`],
])("refuses a chain that freezes the page: %s", (_, inside) =>
  expect(() => cleanSvg(wrap(inside))).toThrow(
    "This SVG has too many parts. Choose a simpler one.",
  ),
);

test.each([
  ["keyframes", `<style>@keyframes a{to{mask:url(#m)}}</style>`],
  ["a variable", `<style>.a{--m:url(#m)}</style>`],
])("refuses a reference that can reach every part: %s", (_, style) =>
  expect(() => cleanSvg(wrap(`${style}<mask id="m"/>${shape}`))).toThrow(SvgError),
);

test("keeps no way to inherit a mask or a filter", () => {
  const svg = cleanSvg(
    wrap(
      `<style>rect{mask:inherit;filter: inherit !important;all:inherit;fill:red}</style><g mask="inherit"><rect style="clip-path:inherit" filter="Inherit/**/"/></g>`,
    ),
  );
  expect(svg).not.toMatch(/inherit|all:/i);
  expect(svg).toContain("{fill:red}");
});

test.each([
  [
    "steps of one filter",
    `<filter id="f">${"<feGaussianBlur/>".repeat(30)}</filter><rect filter="url(#f)"/>`,
  ],
  [
    "shapes with a filter",
    `<filter id="f"><feMorphology/></filter>${`<rect filter="url(#f)"/>`.repeat(30)}`,
  ],
  [
    "groups with a filter",
    `<filter id="f"><feTurbulence/></filter>${`<g filter="url(#f)">`.repeat(30)}<rect/>${"</g>".repeat(30)}`,
  ],
  [
    "shadow steps",
    `<filter id="f">${"<feDropShadow/>".repeat(30)}</filter><rect filter="url(#f)"/>`,
  ],
  [
    "steps that thicken",
    `<filter id="f">${"<feMorphology/>".repeat(2)}</filter><rect filter="url(#f)"/>`,
  ],
  [
    "steps that read the one before twice",
    `<filter id="f">${"<feMerge><feMergeNode/><feMergeNode/></feMerge>".repeat(8)}</filter><rect filter="url(#f)"/>`,
  ],
  [
    "steps that read a named one twice",
    `<filter id="f">${Array.from({ length: 8 }, (_, i) => `<feBlend in="r${i}" in2="r${i}" result="r${i + 1}"/><feFlood/>`).join("")}</filter><rect filter="url(#f)"/>`,
  ],
  ["blended shapes", `<style>rect{mix-blend-mode:difference}</style>${"<rect/>".repeat(200)}`],
  ["groups with an opacity", `<g opacity=".9"><rect/><rect/></g>`.repeat(200)],
  [
    "parts in motion",
    `<style>rect{animation:a 1s}@keyframes a{to{opacity:0}}</style>${"<rect/>".repeat(200)}`,
  ],
  ["filter functions", `<style>rect{filter:${"blur(9px) ".repeat(30)}}</style><rect/>`],
  [
    "shapes with a filter function",
    `<style>rect{filter:drop-shadow(1px 1px 9px red)}</style>${"<rect/>".repeat(30)}`,
  ],
])("refuses too many %s", (_, inside) =>
  expect(() => cleanSvg(wrap(inside))).toThrow(
    "This SVG has too many parts. Choose a simpler one.",
  ),
);

test("keeps a large drawing that a program wraps in a clip path", () => {
  const svg = cleanSvg(
    wrap(
      `<g clip-path="url(#c)">${`<path d="M0 0h9" fill="url(#g)"/>`.repeat(500)}</g>` +
        `<defs><clipPath id="c"><rect width="9" height="9"/></clipPath><linearGradient id="g"><stop/></linearGradient></defs>`,
    ),
  );
  expect(svg.match(/<path/g)).toHaveLength(500);
});

test("keeps a link whose prefix has another name than xlink", () => {
  const svg = cleanSvg(
    `<svg viewBox="0 0 9 9" xmlns:x="http://www.w3.org/1999/xlink"><linearGradient id="a"/><linearGradient id="b" x:href="#a"/>${shape}</svg>`,
  );
  expect(svg).toContain(` href="#${markOf(svg)}-a"`);
});

test("refuses a drawing that reads differently the last time", () => {
  lastRead.changes = true;
  const text = wrap(shape);
  try {
    expect(() => cleanSvg(text)).toThrow("We couldn't read this SVG. Choose another file.");
  } finally {
    lastRead.changes = false;
  }
  expect(cleanSvg(text)).toContain("<circle");
});

test("refuses a drawing that is too large after cleaning", () => {
  const inside = `<style>.a{fill:red}</style>` + `<g class="a a a a a a a a"/>`.repeat(990);
  expect(new TextEncoder().encode(wrap(inside + shape)).length).toBeLessThan(50 * 1024);
  expect(() => cleanSvg(wrap(inside + shape))).toThrow(
    "This SVG has too many styles and names for 50 KB. Choose a simpler one.",
  );
});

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
    const svg = cleanSvg(wrap(`<style>.play .a{opacity:0}</style><circle class="a" r="3"/>`));
    const mark = markOf(svg);
    expect(svg).toContain(`.play .${mark}-a:where(`);
  });

  test("a class play of the drawing itself keeps its style", () => {
    const svg = cleanSvg(wrap(`<style>.play{fill:#fff}</style><circle class="play" r="3"/>`));
    expect(svg).toContain(`>.${markOf(svg)}-play:where(`);
    expect(svg).toContain(`class="${markOf(svg)}-play"`);
    expect(cleanSvg(svg)).toBe(svg);
  });

  test("cannot change the counters, the transitions or the reading order of the page", () => {
    const svg = cleanSvg(
      wrap(
        `<style>.a{counter-increment:n;counter-reset:n;text-shadow:0 0 9px red;view-transition-name:root;fill:red}</style>` +
          `<g class="a" aria-owns="x" aria-controls="x" aria-label="A" aria-hidden="true">${shape}</g>`,
      ),
    );
    expect(svg).not.toMatch(/counter|transition|shadow|aria-owns|aria-controls/);
    expect(svg).toContain("{fill:red}");
    expect(svg).toContain('aria-label="A" aria-hidden="true"');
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

test("keeps a logo with 5 blurred shapes", () => {
  const blurred = Array.from(
    { length: 5 },
    (_, i) =>
      `<filter id="f${i}"><feFlood result="B"/><feBlend in="SourceGraphic" in2="B"/><feGaussianBlur stdDeviation="2"/></filter>` +
      `<g opacity=".5" filter="url(#f${i})"><ellipse rx="9" ry="4"/></g>`,
  ).join("");
  expect(cleanSvg(wrap(blurred)).match(/<ellipse/g)).toHaveLength(5);
});

test("keeps the shadow that Figma writes", () => {
  const shadow =
    `<filter id="f"><feFlood flood-opacity="0" result="B"/><feColorMatrix in="SourceAlpha" result="h"/><feOffset dy="4"/>` +
    `<feGaussianBlur stdDeviation="2"/><feColorMatrix/><feBlend in2="B" result="e"/><feBlend in="SourceGraphic" in2="e"/></filter>`;
  const svg = cleanSvg(wrap(`${shadow}<g filter="url(#f)">${shape.repeat(50)}</g>`));
  expect(svg).toContain("<feBlend");
});

test("keeps the name of feDropShadow, which jsdom writes in small letters", () =>
  expect(cleanSvg(wrap(`<filter id="f"><feDropShadow dx="1"/></filter>${shape}`))).toContain(
    '<feDropShadow dx="1"/>',
  ));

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
  [
    "many rules with a reference",
    `<style>${".b{fill:url(#a)}".repeat(1300)}</style>` + `<g class="b"/>`.repeat(990),
  ],
  ["many selectors", `<style>${"a,".repeat(12_000)}a{fill:url(#a)}</style>` + "<g/>".repeat(990)],
  [
    "many references in one rule",
    `<style>.b{x:${"url(#a) ".repeat(3_500)}}</style>` + `<g class="b"/>`.repeat(990),
  ],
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
