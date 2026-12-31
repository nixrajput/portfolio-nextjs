import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";
import { BRAND, GROUND, INK, hexToRgb } from "@/lib/brand";
import { DEFAULT_PALETTE, PALETTES } from "@/lib/palettes";

/**
 * Drift guard between brand.ts and globals.css. Every expectation is DERIVED from brand.ts,
 * never hardcoded: hardcoding the hexes in both places lets the test pass while the two files
 * disagree, which is how manifest.ts drifted to #07070c.
 */
describe("globals.css mirrors brand.ts", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

  it("registers the brand ramp as @theme colour tokens", () => {
    expect(css).toContain("@theme {");
    expect(css).toContain(`--color-brand-deep: ${BRAND.deep}`);
    expect(css).toContain(`--color-brand-mid: ${BRAND.mid}`);
    expect(css).toContain(`--color-brand-bright: ${BRAND.bright}`);
  });

  it("exposes the raw brand ramp for arbitrary-value utilities", () => {
    // Components use border-(--brand-deep)/40, which reads the bare name rather than
    // the --color-* namespace, so both have to exist and agree.
    expect(css).toContain(`--brand-deep: ${BRAND.deep}`);
    expect(css).toContain(`--brand-mid: ${BRAND.mid}`);
    expect(css).toContain(`--brand-bright: ${BRAND.bright}`);
  });

  it("mirrors the ramp as channel lists for arbitrary-value glows", () => {
    // Glows live in Tailwind arbitrary values, which cannot read brand.ts. Five stayed on the
    // old palette because they were literal decimal rgba() - invisible to a hex search.
    expect(css).toContain(`--brand-deep-rgb: ${hexToRgb(BRAND.deep).join(" ")}`);
    expect(css).toContain(`--brand-mid-rgb: ${hexToRgb(BRAND.mid).join(" ")}`);
    expect(css).toContain(`--brand-bright-rgb: ${hexToRgb(BRAND.bright).join(" ")}`);
  });

  it("mirrors the grounds and ink for both themes", () => {
    expect(css).toContain(`--bg: ${GROUND.light}`);
    expect(css).toContain(`--fg: ${INK.light}`);
    expect(css).toContain(`--bg: ${GROUND.dark}`);
    expect(css).toContain(`--fg: ${INK.dark}`);
  });

  it("keeps the @theme -> :root/.dark indirection that opacity modifiers depend on", () => {
    // Tailwind v4 only generates /40-style modifiers for colours registered in @theme,
    // and @theme cannot hold theme-switched values. Inlining a literal here instead of
    // var(--bg) silently kills every opacity modifier in the codebase.
    expect(css).toContain("--color-background: var(--bg)");
    expect(css).toContain("--color-foreground: var(--fg)");
    expect(css).toContain("--color-surface: var(--surface)");
  });

  it("defines the per-theme tokens in both theme blocks", () => {
    for (const token of [
      "--name-stroke",
      "--overlay-bg",
      "--chip-surface",
      "--accent-on-chip",
      "--gradient-brand",
      "--gradient-ink",
      "--nav-pill-opacity",
    ]) {
      const occurrences = css.match(new RegExp(`${token}:`, "g"))?.length ?? 0;
      expect(occurrences, `${token} should be set for light and dark`).toBeGreaterThanOrEqual(2);
    }
  });

  it("derives the accent text from --accent-on-chip, deeper in the light palettes", () => {
    // Every theme block sets --accent-on-chip. A literal --period in one of them would beat
    // the shared rule by specificity and bring back the low-contrast text.
    expect(css).not.toMatch(/--period: #/);
    expect(css).toContain("--period: var(--accent-on-chip);");
    expect(css).toContain("--period: color-mix(in srgb, var(--accent-on-chip) 66%, var(--fg));");
  });

  it("defines a [data-palette] block for every selectable palette except the default", () => {
    for (const { id } of PALETTES) {
      if (id === DEFAULT_PALETTE) {
        // Iris is :root/.dark, so an override block would be dead weight that could
        // silently disagree with the default.
        expect(css, "the default palette must not have an override block").not.toContain(
          `[data-palette="${id}"]`,
        );
        continue;
      }
      // The :root prefix is the point: a bare [data-palette] ties with :root at (0,1,0) and
      // would win only by source order.
      expect(css).toContain(`:root[data-palette="${id}"] {`);
      expect(css).toContain(`[data-palette="${id}"]:not(.dark) {`);
      expect(css).toContain(`[data-palette="${id}"].dark {`);
    }
  });

  it("mirrors each palette's picker swatch ramp in its CSS block", () => {
    // The swatches in AppearanceMenu are drawn from palettes.ts while the applied colours
    // come from this CSS, so a mismatch would show one colour and apply another.
    for (const { id, ramp } of PALETTES) {
      if (id === DEFAULT_PALETTE) continue;
      const start = css.indexOf(`:root[data-palette="${id}"] {`);
      const block = css.slice(start, css.indexOf("}", start));
      const [deep, mid, bright] = ramp;
      expect(block, `${id} deep`).toContain(`--brand-deep: ${deep}`);
      expect(block, `${id} mid`).toContain(`--brand-mid: ${mid}`);
      expect(block, `${id} bright`).toContain(`--brand-bright: ${bright}`);
      // And the channel lists that the arbitrary-value glows read.
      expect(block, `${id} deep channels`).toContain(
        `--brand-deep-rgb: ${hexToRgb(deep).join(" ")}`,
      );
      expect(block, `${id} bright channels`).toContain(
        `--brand-bright-rgb: ${hexToRgb(bright).join(" ")}`,
      );
    }
  });

  it("keeps the pre-paint allowlist in layout.tsx in step with PALETTES", () => {
    // layout.tsx hardcodes the ids because the script runs before any module loads. Nothing
    // else compares the two, so a new palette could be selectable yet never survive a reload.
    const layout = readFileSync(join(process.cwd(), "src/app/layout.tsx"), "utf-8");
    const listed = layout.match(/\[((?:'[a-z]+',?\s*)+)\]\.indexOf\(p\)/)?.[1];
    expect(listed, "pre-paint allowlist not found in layout.tsx").toBeDefined();
    const ids = [...(listed ?? "").matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort();
    const expected = PALETTES.map((p) => p.id)
      .filter((id) => id !== DEFAULT_PALETTE)
      .sort();
    expect(ids).toEqual(expected);
  });

  describe("on paper", () => {
    // Tokens of the dark theme that paint nothing on a printed page. --background and
    // --foreground only point at --bg and --fg.
    const unprinted = [
      "--background",
      "--foreground",
      "--ring",
      "--overlay-bg",
      "--gradient-brand",
      "--nav-pill-opacity",
    ];
    const print = css.match(/@media print \{\s*:root\.dark \{([^}]*)\}/)?.[1] ?? "";
    const names = (block: string) => [...block.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);

    it("prints the dark theme with the ink and ground of the light one", () => {
      expect(print).toContain(`--fg: ${INK.light}`);
      expect(print).toContain(`--bg: ${GROUND.light}`);
    });

    it("has a print value for each token that a dark theme changes", () => {
      const dark = [...css.matchAll(/(?<!:root)\.dark \{([^}]*)\}/g)].flatMap((m) => names(m[1]));
      const needed = [...new Set(dark)].filter((name) => !unprinted.includes(name));
      expect(needed).toContain("--gradient-ink");
      expect(names(print)).toEqual(expect.arrayContaining(needed));
    });

    it("comes after the palette blocks, which tie with it", () => {
      expect(css.indexOf(":root.dark {")).toBeGreaterThan(css.lastIndexOf(`"].dark {`));
    });
  });

  it("defines the font tokens", () => {
    expect(css).toContain("--font-sans: var(--font-geist-sans)");
    expect(css).toContain("--font-mono: var(--font-geist-mono)");
  });
});
