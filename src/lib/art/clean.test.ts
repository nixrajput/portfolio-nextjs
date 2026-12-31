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
  [
    "masks in a rule for a class that is not another one",
    chain(
      (id, use) => `<mask id="${id}">${four(`class="${use}"`)}</mask>`,
      [0, 1, 2, 3, 4, 5].map((i) => `.c${i}:not(.d){mask:url(#c${i})}`).join(""),
    ),
  ],
  [
    "a target with the id of a harmless part",
    `<mask id="a">${"<rect/>".repeat(60)}</mask><mask id="a"/>${`<rect mask="url(#a)"/>`.repeat(60)}`,
  ],
  ["a pattern on a group", `<pattern id="a"/><g fill="url(#a)">${"<rect/>".repeat(9)}</g>`],
  ["a pattern in letters", `<pattern id="a"/><style>text{fill:url(#a)}</style><text>MWM</text>`],
  ["a marker on a group", `<marker id="a"/><g marker-end="url(#a)"><path d="M0 0h9"/></g>`],
  [
    "a pattern that a marker takes from its path",
    `<pattern id="a"/><marker id="b"><path fill="context-stroke"/></marker><path stroke="url(#a)" marker-end="url(#b)"/>`,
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
      `<style>rect{mask:inherit;filter: inherit !important;mask:inherit ! important;mask:inherit/**/!/**/important;mask:var(--z,inherit);all:inherit;fill:red}</style>` +
        `<g mask="inherit"><rect style="clip-path:inherit" filter="Inherit/**/" mask="inherit ! important"/></g>`,
    ),
  );
  expect(svg).not.toMatch(/inherit|all:/i);
  expect(svg).toContain("{fill:red}");
});

const NOT_PLAIN =
  "This SVG has a style that loads a file or that we can't check. Export it with plain styles.";

test.each([
  ["a gradient as a background", `<style>svg{background:linear-gradient(red,blue)}</style>`],
  ["a mask from a variable", `<style>rect{mask:var(--m)}</style>`],
  ["a mask with a size", `<style>rect{mask:url(#m) 0 0/1px 1px}</style>`],
  ["two masks", `<style>rect{mask:url(#m),url(#m)}</style>`],
  ["a mask from a variable in an attribute", `<rect mask="var(--m)"/>`],
  ["a clip path from a variable", `<style>rect{clip-path:var(--m)}</style>`],
  ["a marker from a variable", `<path style="marker-end:var(--m)"/>`],
  ["filter functions from a variable", `<style>rect{--f:blur(9px);filter:var(--f)}</style>`],
  ["a filter from a variable in an attribute", `<rect filter="var(--f, blur(9px))"/>`],
  ["a filter with a function", `<style>rect{filter:url(#m) blur(9px)}</style>`],
  ["two fills", `<style>rect{fill:url(#m) url(#m)}</style>`],
  ["a fill from the fallback of a variable", `<style>rect{fill:var(--a,url(#m))}</style>`],
  [
    "a gradient that repeats",
    `<style>svg{background:linear-gradient(red,blue) 0 0/1px 1px}</style>`,
  ],
  ["a gradient of the page that repeats", `<style>svg{background:var(--g) 0 0/1px 1px}</style>`],
  ["many octaves", `<filter id="m"><feTurbulence numOctaves="6"/></filter>`],
  ["octaves in another form", `<filter id="m"><feTurbulence numOctaves="1e5"/></filter>`],
  ["dashes in another unit", `<style>rect{stroke-dasharray:.001%}</style>`],
  ["dashes from a variable", `<rect stroke-dasharray="var(--d)"/>`],
])("refuses %s", (_, inside) => expect(() => cleanSvg(wrap(inside + shape))).toThrow(NOT_PLAIN));

test("keeps the plain forms of a reference, a filter, a dash and an octave", () => {
  const css =
    ".a{mask:url(#m)!important;clip-path:circle(9px);fill:url(#g) #fff;stroke:var(--c,red);filter:blur(2px);background:var(--c);stroke-dasharray:4px,2 !important}" +
    ".b{mask:none;filter:none;clip-path:none;stroke-dasharray:none}";
  const svg = cleanSvg(
    wrap(
      `<style>${css}</style><linearGradient id="g"/><mask id="m"/><filter id="f"><feTurbulence numOctaves="5"/></filter><rect class="a" stroke-dasharray="1 7"/>`,
    ),
  );
  expect(plain(svg)).toContain(css);
  expect(svg).toContain('numOctaves="5"');
  expect(svg).toContain('stroke-dasharray="1 7"');
});

const SIZES =
  "This SVG sets sizes or positions in its styles. Export it with presentation attributes instead of CSS.";

test.each([
  ["a rectangle", `<style>rect{width:9px;height:9px}</style><rect/>`],
  ["a circle", `<style>.a{R:4px}</style><circle class="a"/>`],
  ["a path in a style attribute", `<path style="fill:red;d:path('M0 0h9')"/>`],
  ["a part with another value in its attribute", `<rect width="4" style="width:9px"/>`],
  ["a part without the attribute", `<ellipse style="rx:9px;ry:9px"/>`],
  ["a use", `<use href="#a" style="x:9px"/>`],
  ["every part", `<style>*{cx:9px}</style>`],
  ["one of two selectors", `<style>svg,g>#a{y:9px}</style><rect id="a"/>`],
  ["an inner drawing", `<style>svg{width:9px}</style><svg/>`],
  ["a rule for wide screens", `<style>@media (min-width:9px){rect{height:9px}}</style><rect/>`],
  ["a motion", `<style>@keyframes k{to{r:9px}}</style>`],
])("refuses a size or a position in the style of %s", (_, inside) =>
  expect(() => cleanSvg(wrap(inside + shape))).toThrow(SIZES),
);

test("drops a size in a style that changes nothing in the drawing", () => {
  const svg = cleanSvg(
    `<svg viewBox="0 0 9 9" id="a" class="b" style="width:100%;height:auto"><style>svg,#a,.b{width:24px;fill:red}.unused{r:9px}text{x:9px}</style>` +
      `<rect width="4" height="4px" style="width:4px;height:4 !important;x:0;fill:red"/><g style="width:9px"/><text>a</text></svg>`,
  );
  expect(plain(svg)).toContain(
    '<style>svg,#a,.b{fill:red}.unused{}text{}</style><rect width="4" height="4px" style="fill:red"/><g/>',
  );
});

test("drops what a drawing does not need or what the count cannot see", () => {
  const svg = cleanSvg(
    wrap(
      `<style>.a{marker:url(#m);marker-mid:url(#m);all:unset;backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);` +
        `box-shadow:0 0 9px red;background-size:1px 1px;will-change:transform;transition:all 9s;z-index:9;stroke-dasharray:0 0;fill:red}` +
        `@keyframes k{to{filter:blur(9px);mask:none;mix-blend-mode:hue;stroke-dasharray:1 2;opacity:0}}</style>` +
        `<marker id="m"/><path class="a" marker-mid="url(#m)"/><filter id="f"><feConvolveMatrix/></filter>`,
    ),
  );
  expect(plain(svg)).toContain("<style>.a{fill:red}@keyframes k{to{opacity:0}}</style>");
  expect(svg).not.toMatch(/marker-mid|feConvolveMatrix/);
});

test("a line separator becomes a space, because it closes the page in WebKit", () => {
  const svg = cleanSvg(wrap(`<text aria-label="a&#x2029;b">a&#x2028;b\u2028c\u2029d&#13;e</text>`));
  expect(svg).toContain('aria-label="a b">a b c d e</text>');
  expect(cleanSvg(svg)).toBe(svg);
});

test("keeps a label with a colon", () =>
  expect(cleanSvg(wrap(`<g aria-label="Siphon: a tool">${shape}</g>`))).toContain(
    'aria-label="Siphon: a tool"',
  ));

test.each(['href="#a" xlink:href="#b"', 'xlink:href="#b" href="#a"'])(
  "follows href like a browser: %s",
  (links) => {
    const svg = cleanSvg(wrap(`<rect id="a"/><rect id="b"/><use ${links}/>`));
    expect(svg).toContain(`<use href="#${markOf(svg)}-a"/>`);
  },
);

test.each([
  [
    "steps of one filter",
    `<filter id="f">${"<feGaussianBlur/>".repeat(30)}</filter><rect filter="url(#f)"/>`,
  ],
  ["steps in a row", `<filter id="f">${"<feTile/>".repeat(25)}</filter><rect filter="url(#f)"/>`],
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
  ["steps that thicken", `<filter id="f"><feMorphology/></filter><rect filter="url(#f)"/>`],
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
  [
    "uses of a long path",
    `<path id="p" d="M0 0${"L400 260".repeat(4_500)}"/>${`<use href="#p"/>`.repeat(200)}`,
  ],
  [
    "shapes with a long clip path",
    `<style>rect{clip-path:polygon(${"0 0,9px 9px,".repeat(3_000)}0 0)}</style>${"<rect/>".repeat(200)}`,
  ],
  [
    "shapes with long keyframes",
    `<style>rect{animation:a 1s}@keyframes a{to{clip-path:polygon(${"0 0,9px 9px,".repeat(3_000)}0 0)}}</style>${"<rect/>".repeat(20)}`,
  ],
  ["letters", `<text id="t">${"MW ".repeat(9_000)}</text><use href="#t"/>`],
  ["dashes", `<rect width="400" height="260" stroke-dasharray=".001"/>`],
  ["dashes from a group", `<g style="stroke-dasharray:.001"><rect width="400" height="260"/></g>`],
  ["dashes on a long line", `<path d="M0 0L1e9 0" stroke-dasharray="4"/>`],
  ["dashes in per cent", `<rect width="9999%" height="9" stroke-dasharray="4"/>`],
  ["dashes for a path length", `<path d="M0 0h9" pathLength="1e9" stroke-dasharray="4"/>`],
  [
    "dashes on a curve that swings out",
    `<path d="M0 0q9 9 9 0${"t1 0t-1 0".repeat(4_000)}" stroke-dasharray="1"/>`,
  ],
  [
    "dashes on large letters",
    `<style>text{font:900em x;stroke-dasharray:1}</style><text>${"MW".repeat(300)}</text>`,
  ],
  [
    "dashes on a line without scaling",
    `<path transform="scale(1e9)" vector-effect="non-scaling-stroke" d="M0 0h9" stroke-dasharray="4"/>`,
  ],
  ["dashes on a calculated line", `<rect width="calc(9px*99*99*99*99)" stroke-dasharray="4"/>`],
  [
    "shapes with a gradient that repeats",
    `<linearGradient id="g" spreadMethod="repeat"/>${`<rect fill="url(#g)"/>`.repeat(60)}`,
  ],
  ["groups in each other", `${"<g>".repeat(32)}<rect/>${"</g>".repeat(32)}`],
  ["selectors that count", `<style>${"rect:last-of-type{fill:red}".repeat(101)}</style><rect/>`],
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

test.each(["head", "body", "title", "images", "location"])(
  "keeps the id %s, which is also a name of the page",
  (id) => {
    const svg = cleanSvg(
      wrap(
        `<style>#${id}{opacity:.5}</style><linearGradient id="${id}"/><rect fill="url(#${id})"/><use href="#${id}"/>`,
      ),
    );
    const own = `${markOf(svg)}-${id}`;
    expect(svg).toContain(` id="${own}"`);
    expect(svg).toContain(`fill="url(#${own})"`);
    expect(svg).toContain(`<use href="#${own}"/>`);
    expect(svg).toContain(`<style>#${own}:where(`);
  },
);

test("lets no name and no bare id through, so no part stands in for a part of the page", () => {
  const names = ["body", "head", "title", "cookie", "getElementById", "s0000000a-body", "x"];
  const svg = cleanSvg(
    wrap(
      `<form name="body" id="head"><input name="attributes"/></form><g NAME="title" x:name="body">${shape}</g>` +
        names.map((n) => `<g name="${n}" id="${n}"><rect name="${n}"/></g>`).join(""),
    ),
  );
  expect(svg).not.toMatch(/name=|<form|<input/i);
  const ids = [...inline(svg).querySelectorAll("[id]")].map((el) => el.id);
  expect(ids).toEqual(names.map((n) => `${markOf(svg)}-${n}`));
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

test.each([
  ["an attribute that is only a comment", `<rect fill="/**/"/>`],
  ["comments around a value", `<rect fill="/**/red/**/" transform="/**/scale(2)/**/"/>`],
  ["a line separator at the edge of a value", `<rect style="fill:&#x2028;red&#x2029;"/>`],
  [
    "control characters at the edges",
    `<rect fill="&#1;red&#1;" class="&#1;a"/><style>&#1;.a{fill:&#1;red}</style>`,
  ],
])("cleaning twice keeps the text and the prefix: %s", (_, inside) => {
  const once = cleanSvg(wrap(inside + shape));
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

test("takes control characters out, and keeps tabs and line breaks", () => {
  const svg = cleanSvg(
    wrap(
      `<text aria-label="a&#1;b&#x1F;c\u0002d">a&#1;b&#0008c&#x0b;d\u0003e&#127;f&#xFFFE;g\tb\nc&#9;d&#10;e&#100;f<![CDATA[\u0004]]></text>`,
    ),
  );
  expect(svg).toContain('aria-label="a b c d">a b c d e f g\tb\nc\td\nedf </text>');
  const file = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(file.querySelector("parsererror")).toBeNull();
});

test("a control character hides no reference and no address", () => {
  for (const one of ["\u0001", "&#1;", "&#x1;", "&#12;"]) {
    expect(cleanSvg(wrap(`<rect fill="url${one}(//x.test/a)"/>`))).toContain('fill="url (');
    expect(() => cleanSvg(wrap(`<style>rect{fill:u${one}rl(//x.test/a)}</style>${shape}`))).toThrow(
      SvgError,
    );
    expect(cleanSvg(wrap(`<use href="java${one}script:alert(1)"/>${shape}`))).not.toMatch(/script/);
  }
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
  [
    "many selectors, references and elements",
    `<style>${"*,".repeat(401)}*{x:${"url(#a) ".repeat(1_500)}}</style>` + "<g/>".repeat(500),
  ],
  [
    "many selectors, declarations and elements",
    `<style>${"*,".repeat(401)}*{${"fill:url(#a);".repeat(1_500)}}</style>` + "<g/>".repeat(500),
  ],
  [
    "references to a deep target",
    `<style>*{${"fill:url(#a);".repeat(2_000)}}</style>${"<g>".repeat(60)}<g id="a"/>${"</g>".repeat(60)}` +
      "<g/>".repeat(800),
  ],
  ["many dashes", `<g stroke-dasharray="${"1".repeat(40_000)}x"/>`],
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
