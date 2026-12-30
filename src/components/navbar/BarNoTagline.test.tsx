import { cleanup, render } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { Bar } from "./Bar";

beforeEach(() => {
  installMatchMedia();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

it("without an active tagline, the bar, its white copy and the menu show no motto", () => {
  render(
    <ThemeProvider attribute="class" enableSystem>
      <Bar tagline={null} socials={[]} hidden={[]} />
    </ThemeProvider>,
  );
  expect(document.querySelector(".dip")).not.toBeNull();
  expect(document.querySelectorAll(".motto")).toHaveLength(0);
  expect(document.querySelectorAll(".menu-foot > span")).toHaveLength(1);
});
