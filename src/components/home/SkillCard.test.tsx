import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SkillCard } from "./SkillCard";

afterEach(cleanup);

const icon = (name: string, iconPath: string) =>
  render(<SkillCard name={name} iconPath={iconPath} />).container.querySelector("img")!;

describe("SkillCard icons", () => {
  it("leaves the coloured Express icon as it is", () => {
    expect(icon("Express.js", "/skills/express.svg")).not.toHaveClass("invert");
  });

  // White glyph + invert in light = readable in both themes.
  it("draws the GitHub glyph white and inverts it in light only", () => {
    expect(icon("GitHub", "/skills/github.svg")).toHaveClass("invert", "dark:invert-0");
    expect(readFileSync("public/skills/github.svg", "utf8")).toContain('fill="#fff"');
  });
});
