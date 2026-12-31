// @vitest-environment node
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import postcss, { type AtRule, type Rule } from "postcss";
import { compile } from "tailwindcss";
import { describe, expect, test } from "vitest";
import { DEFAULT_PALETTE, PALETTES } from "@/lib/palettes";

const dir = join(process.cwd(), "src/styles");
const files = readdirSync(dir)
  .filter((name) => name.endsWith(".css"))
  .map((name) => ({ name, css: readFileSync(join(dir, name), "utf-8") }));

const rulesOf = (css: string) => {
  const rules: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    // Keyframe steps are rules too, but not selectors.
    if (!(rule.parent as Partial<AtRule>).name?.endsWith("keyframes")) rules.push(rule);
  });
  return rules;
};

test("there is a base file", () => {
  expect(files.map((f) => f.name)).toContain("base.css");
});

test("each file names the layer order first", () => {
  for (const { name, css } of files)
    expect(css.split("\n")[0], name).toBe("@layer theme, base, components, utilities;");
});

test("every rule is inside @layer components", () => {
  for (const { name, css } of files) {
    const [order, ...rest] = postcss.parse(css).nodes.filter((n) => n.type !== "comment");
    expect(order.toString(), name).toContain("@layer");
    for (const node of rest)
      expect(node.toString().startsWith("@layer components {"), name).toBe(true);
  }
});

test("no class is defined as a base class in two files", () => {
  const home = new Map<string, string>();
  for (const { name, css } of files)
    for (const rule of rulesOf(css))
      for (const selector of rule.selectors.filter((s) => /^\.[\w-]+$/.test(s))) {
        expect(home.get(selector) ?? name, selector).toBe(name);
        home.set(selector, name);
      }
});

test("no class name is a Tailwind utility", async () => {
  const names = new Set(
    files.flatMap(({ css }) =>
      rulesOf(css).flatMap((rule) =>
        [...rule.selector.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]),
      ),
    ),
  );
  const isUtility = async (name: string) =>
    (await compile("@tailwind utilities;")).build([name]).includes(`.${name}`);
  // The known clashes prove that the question is asked in the right way.
  for (const name of ["block", "filter", "outline", "container", "grid", "ring", "table", "hidden"])
    expect(await isUtility(name), name).toBe(true);
  expect(names.size).toBeGreaterThan(0);
  for (const name of names) expect(await isUtility(name), `.${name}`).toBe(false);
});

test("no class is the one that next-themes puts on <html>", () => {
  for (const { name, css } of files)
    for (const rule of rulesOf(css)) expect(rule.selector, name).not.toMatch(/\.light(?![\w-])/);
});

const appCss = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

// The class "live" is there before the bundles. A script has to choose what waits below.
test("only the class that a script adds hides a .rise", () => {
  let hiding = 0;
  for (const { name, css } of files)
    for (const rule of rulesOf(css).filter((r) => /\.rise(?![\w-])/.test(r.selector)))
      if (rule.toString().match(/opacity:\s*0\s*;/)) {
        hiding++;
        expect(rule.selector, name).toMatch(/\.wait(?![\w-])/);
      }
  expect(hiding).toBeGreaterThan(0);
});

// The production build turns "0%" into "0", and a "<percentage>" does not accept that.
test("a zero start value of @property survives the minifier", () => {
  let zeros = 0;
  for (const css of [...files.map((f) => f.css), appCss])
    postcss.parse(css).walkAtRules("property", (at) => {
      const value = (prop: string) =>
        at.nodes?.map((n) => (n.type === "decl" && n.prop === prop ? n.value : "")).join("") ?? "";
      if (!/^0(%|[a-z]+)?$/.test(value("initial-value"))) return;
      zeros++;
      expect(value("syntax"), at.params).toMatch(/<(length|length-percentage|number|integer)>/);
    });
  expect(zeros).toBeGreaterThan(0);
});

describe("the liquid fill", () => {
  const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");
  const luminance = (hex: string) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

  test("white text reaches 4.5:1 on the light end of every palette", () => {
    for (const { id, ramp } of PALETTES) {
      let fill = ramp[1] as string;
      if (id !== DEFAULT_PALETTE) {
        const start = globals.indexOf(`:root[data-palette="${id}"] {`);
        const block = globals.slice(start, globals.indexOf("}", start));
        fill = block.match(/--brand-fill: (#[0-9a-f]{6})/)?.[1] ?? "";
      }
      expect(fill, id).not.toBe("");
      expect(1.05 / (luminance(fill) + 0.05), id).toBeGreaterThanOrEqual(4.5);
    }
    expect(globals).toContain("--brand-fill: var(--brand-mid);");
  });
});
