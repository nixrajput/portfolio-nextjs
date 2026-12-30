import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followScroll } from "./follow";

const observers = new Set<() => void>();
const resize = () => [...observers].forEach((call) => call());
const scroll = (y: number) => {
  window.scrollY = y;
  dispatchEvent(new Event("scroll"));
};
const ends: (() => void)[] = [];
const follow = (...args: Parameters<typeof followScroll>) => {
  ends.push(followScroll(...args));
  return ends.at(-1)!;
};

beforeEach(() => {
  window.scrollY = 0;
  // A page that goes on below the screen.
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(10_000);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private call: () => void) {}
      observe() {
        observers.add(this.call);
      }
      disconnect() {
        observers.delete(this.call);
      }
    },
  );
});
afterEach(() => {
  ends.splice(0).forEach((end) => end());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** An element whose place on the screen is what top() says now. */
const element = (top = () => 900 - window.scrollY) => {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => ({ top: top(), height: 200 }) as DOMRect;
  return el;
};

describe("followScroll", () => {
  it("gives the place on the screen on each scroll, once the size is known", () => {
    const paint = vi.fn();
    const end = follow(element(), paint);
    scroll(50);
    expect(paint).not.toHaveBeenCalled();

    scroll(0);
    resize();
    scroll(300);
    expect(paint).toHaveBeenLastCalledWith(600, 200, window.innerHeight, false);

    end();
    paint.mockClear();
    scroll(400);
    expect(paint).not.toHaveBeenCalled();
    expect(observers.size).toBe(0);
  });

  // A sticky column: its place in the page changes while it is stuck.
  it("stays right after a size change while the element is stuck", () => {
    let stuck = false;
    const paint = vi.fn();
    follow(
      element(() => (stuck ? 170 : 900 - window.scrollY)),
      paint,
    );
    resize();
    stuck = true;
    scroll(2000);
    resize();
    stuck = false;
    scroll(700);
    expect(paint).toHaveBeenLastCalledWith(200, 200, window.innerHeight, false);
  });

  it("reads all followers before any of them writes", () => {
    const log: string[] = [];
    for (const name of ["a", "b"]) {
      const el = element(() => (log.push(`read ${name}`), 100));
      follow(el, () => void log.push(`write ${name}`));
    }
    log.length = 0;
    resize();
    expect(log).toEqual(["read a", "read b", "write a", "write b"]);
    log.length = 0;
    scroll(10);
    expect(log).toEqual(["read a", "read b", "write a", "write b"]);
  });

  it("says when the page is scrolled to its end", () => {
    const paint = vi.fn();
    follow(element(), paint);
    resize();
    scroll(10_000 - window.innerHeight);
    expect(paint.mock.lastCall![3]).toBe(true);
  });

  it("stops when paint returns false", () => {
    const paint = vi.fn(() => false);
    follow(element(), paint);
    resize();
    scroll(10);
    expect(paint).toHaveBeenCalledTimes(1);
  });
});
