import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followScroll } from "./follow";

let resize: () => void;
const scroll = (y: number) => {
  window.scrollY = y;
  dispatchEvent(new Event("scroll"));
};

beforeEach(() => {
  window.scrollY = 0;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const element = () => {
  const el = document.createElement("div");
  el.getBoundingClientRect = () => ({ top: 900, height: 200 }) as DOMRect;
  return el;
};

describe("followScroll", () => {
  it("gives the place on the screen without a new read of the layout", () => {
    const el = element();
    const read = vi.spyOn(el, "getBoundingClientRect");
    const paint = vi.fn();
    const end = followScroll(el, paint);
    scroll(50);
    expect(paint).not.toHaveBeenCalled();

    scroll(0);
    resize();
    scroll(300);
    expect(paint).toHaveBeenLastCalledWith(600, 200, window.innerHeight);
    expect(read).toHaveBeenCalledTimes(1);

    end();
    paint.mockClear();
    scroll(400);
    expect(paint).not.toHaveBeenCalled();
  });

  it("stops when paint returns false", () => {
    const paint = vi.fn(() => false);
    followScroll(element(), paint);
    resize();
    scroll(10);
    expect(paint).toHaveBeenCalledTimes(1);
  });
});
