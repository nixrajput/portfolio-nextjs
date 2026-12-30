import { readFileSync, statSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SkillCard } from "./SkillCard";

afterEach(cleanup);

const icons = (name: string, iconPath: string) => [
  ...render(<SkillCard skill={{ name, iconPath }} />).container.querySelectorAll("img"),
];

const seeded = [...readFileSync("src/db/seed.ts", "utf8").matchAll(/"(\/skills\/[^"]+)"/g)].map(
  (m) => m[1],
);

describe("SkillCard icons", () => {
  it("leaves the coloured Express icon as it is", () => {
    const [img] = icons("Express.js", "/skills/express.svg");
    expect(img.className).toBe("");
  });

  // White glyph + invert in light = readable in both themes.
  it("draws the GitHub glyph white and inverts it in light only", () => {
    expect(icons("GitHub", "/skills/github.svg")[0]).toHaveClass("flip");
    expect(readFileSync("public/skills/github.svg", "utf8")).toContain('fill="#fff"');
  });

  it("brightens dark ink on the dark theme", () => {
    expect(icons("GetX", "/skills/getx.webp")[0]).toHaveClass("lift");
  });

  it("has a second AWS drawing for the dark theme", () => {
    expect(icons("AWS", "/skills/aws.svg").map((i) => i.getAttribute("src"))).toEqual([
      "/skills/aws.svg",
      "/skills/aws-dark.svg",
    ]);
  });

  it("draws no broken picture for a skill without an icon", () => {
    expect(icons("Rust", "")).toHaveLength(0);
  });

  it("ships no seeded or second icon file larger than 10 KB", () => {
    expect(seeded.length).toBeGreaterThan(20);
    for (const path of [...seeded, "/skills/aws-dark.svg"])
      expect(statSync(`public${path}`).size, path).toBeLessThanOrEqual(10 * 1024);
  });

  it("seeds no PNG for the icons that have a WebP", () => {
    for (const name of ["getx", "socket-io", "nextjs", "ruby", "rails"])
      expect(seeded).toContain(`/skills/${name}.webp`);
  });
});
