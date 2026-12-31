import { describe, expect, test } from "vitest";
import { sayLines, widthOf } from "./say";

describe("sayLines", () => {
  test("short words share a line", () => {
    expect(sayLines("Ideate, build, and ship").lines.length).toBeLessThan(4);
  });

  test("40 characters make at most 5 lines", () => {
    const text = "W".repeat(8) + " " + "wonder ".repeat(4) + "ab";
    expect(sayLines(text).lines.length).toBeLessThanOrEqual(5);
  });

  test("every word stays, in its order", () => {
    expect(sayLines("  Think,  build,\nand ship  ").lines.flat()).toEqual([
      "Think,",
      "build,",
      "and",
      "ship",
    ]);
  });

  test("up to 4 words are few", () => {
    expect(sayLines("Think, build, and ship").few).toBe(true);
    expect(sayLines("one two three four five").few).toBe(false);
  });

  test("M and W count as wide, I and commas as narrow", () => {
    expect(widthOf(["MMMMMMMM"])).toBeCloseTo(10.8);
    expect(widthOf(["IIIIIIII,,"])).toBe(5);
    expect(sayLines("Supercalifragilisticexpialidocious work").width).toBeGreaterThan(25);
  });
});
