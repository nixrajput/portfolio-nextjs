import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMotion } from "@/lib/look";
import { installMatchMedia } from "@/test/matchMedia";
import { TextEffect } from "./TextEffect";

let tell: (top: number, isIntersecting?: boolean) => void;
let resize: () => void = () => {};

beforeEach(() => {
  installMatchMedia();
  // A page that goes on below the screen.
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(10_000);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private call: () => void) {}
      observe() {
        resize = this.call;
      }
      disconnect() {}
    },
  );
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
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Puts the heading at this place, as the observer of its kind would tell it. */
const place = (kind: Kind, top: number) => {
  if (kind !== "level") return act(() => tell(top, top < window.innerHeight));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    top,
    height: 60,
  } as DOMRect);
  act(() => resize());
};

const heading = (kind: Kind) =>
  render(
    <h2>
      <TextEffect kind={kind}>A bit about me</TextEffect>
    </h2>,
  ).container.querySelector("h2")!;

type Kind = "letters" | "level" | "wipe" | "flow";
const KINDS: Kind[] = ["letters", "level", "wipe", "flow"];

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

  it.each(KINDS)("leaves %s on the screen at the start alone", (kind) => {
    const h2 = heading(kind);
    place(kind, 100);
    expect(h2.textContent).toBe("A bit about me");
    expect(fx(h2).className).toBe(`fx-${kind}`);
  });

  it.each(KINDS)("gives %s back when motion is switched off", (kind) => {
    const h2 = heading(kind);
    place(kind, window.innerHeight + 100);
    expect(fx(h2)).toHaveClass("wait");

    act(() => setMotion(false));
    expect(fx(h2).className).toBe(`fx-${kind}`);
    expect(fx(h2).childNodes).toHaveLength(1);
    expect(fx(h2).textContent).toBe("A bit about me");
    // A call that was already on its way changes nothing.
    place(kind, 100);
    expect(fx(h2).className).toBe(`fx-${kind}`);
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

  it("fills a level heading as it comes up", () => {
    const h2 = heading("level");
    place("level", window.innerHeight + 100);
    expect(fx(h2).style.getPropertyValue("--p")).toBe("0.000");
    place("level", 100);
    expect(fx(h2).style.getPropertyValue("--p")).toBe("1.000");
  });

  // A tall window with nothing after the section: the heading cannot come higher.
  it("fills a level heading at the end of the page", () => {
    const h2 = heading("level");
    place("level", window.innerHeight + 100);
    window.scrollY = 10_000 - window.innerHeight;
    place("level", window.innerHeight - 100);
    expect(fx(h2).style.getPropertyValue("--p")).toBe("1.000");
    window.scrollY = 0;
  });

  it("hides a wipe when it starts below the screen", () => {
    const h2 = heading("wipe");
    act(() => tell(window.innerHeight + 100));
    expect(fx(h2)).toHaveClass("fx-wipe", "wait");
  });
});
