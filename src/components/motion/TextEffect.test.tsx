import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { TextEffect } from "./TextEffect";

let tell: (top: number, isIntersecting?: boolean) => void;

beforeEach(() => {
  installMatchMedia();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        tell = (top, isIntersecting = false) =>
          callback(
            [{ isIntersecting, boundingClientRect: { top } } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      disconnect() {}
    },
  );
  document.documentElement.classList.add("live");
});

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("live");
  vi.unstubAllGlobals();
});

const heading = (kind: "letters" | "wipe" | "flow") =>
  render(
    <h2>
      <TextEffect kind={kind}>A bit about me</TextEffect>
    </h2>,
  ).container.querySelector("h2")!;

const fx = (h2: HTMLElement) => h2.firstElementChild as HTMLElement;

describe("TextEffect", () => {
  it.each(["letters", "wipe", "level", "flow"] as const)(
    "%s is plain text in the server HTML",
    (kind) => {
      const html = renderToString(<TextEffect kind={kind}>A bit about me</TextEffect>);
      expect(html).toContain(">A bit about me<");
      expect(html).not.toMatch(/wait|said/);
    },
  );

  it("leaves a heading that is on the screen at the start alone", () => {
    const h2 = heading("letters");
    act(() => tell(100, true));
    expect(h2.textContent).toBe("A bit about me");
    expect(fx(h2)).not.toHaveClass("wait");
  });

  it("reads a heading in letters once", () => {
    const h2 = heading("letters");
    act(() => tell(window.innerHeight + 100));
    expect(fx(h2)).toHaveClass("wait");
    expect(h2.querySelectorAll("i")).toHaveLength("A bit about me".replaceAll(" ", "").length);
    // One text node outside aria-hidden: that is all assistive technology gets.
    expect(screen.getByRole("heading", { name: "A bit about me" })).toBe(h2);
    const read = [...fx(h2).children].filter((c) => !c.hasAttribute("aria-hidden"));
    expect(read).toHaveLength(1);
    expect(read[0].childNodes).toHaveLength(1);
    expect(read[0].textContent).toBe("A bit about me");

    act(() => tell(100, true));
    expect(fx(h2)).toHaveClass("said");
    expect(fx(h2)).not.toHaveClass("wait");
  });

  it("splits a paragraph in words and keeps its text", () => {
    const h2 = heading("flow");
    act(() => tell(window.innerHeight + 100));
    expect(h2.querySelectorAll(".w")).toHaveLength(4);
    expect(h2.textContent).toBe("A bit about me");
  });

  it("hides a wipe only when it starts below the screen", () => {
    const h2 = heading("wipe");
    act(() => tell(window.innerHeight + 100));
    expect(fx(h2)).toHaveClass("fx-wipe", "wait");
  });
});
