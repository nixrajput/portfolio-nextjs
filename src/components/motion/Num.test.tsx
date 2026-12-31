import { act, cleanup, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMotion } from "@/lib/look";
import { installMatchMedia } from "@/test/matchMedia";
import { Num } from "./Num";

type Seen = Partial<IntersectionObserverEntry> & { top?: number; height?: number };
let tell: (...entries: Seen[]) => void;
let observers = 0;
let frames: FrameRequestCallback[] = [];
let now = 0;

/** Runs frames by hand, 50 ms each. */
function pass(count: number) {
  for (let i = 0; i < count; i++) {
    const due = frames.splice(0);
    now += 50;
    act(() => due.forEach((frame) => frame(now)));
  }
}

const below = () => ({ isIntersecting: false, top: window.innerHeight + 200 });
const onScreen = () => ({ isIntersecting: true, top: 100 });

beforeEach(() => {
  installMatchMedia();
  observers = 0;
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        observers++;
        tell = (...entries) =>
          callback(
            entries.map(
              (e) =>
                ({
                  ...e,
                  boundingClientRect: { top: e.top, height: e.height },
                }) as unknown as IntersectionObserverEntry,
            ),
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  document.documentElement.classList.add("live");
});

afterEach(() => {
  cleanup();
  pass(40);
  document.documentElement.classList.remove("live");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = (value: number | string) =>
  render(<Num value={value} />).container.firstElementChild as HTMLElement;

describe("Num", () => {
  it("has the true number in the server HTML, and nothing hidden", () => {
    const html = renderToString(<Num value="548+" />);
    expect(html).toContain(">548+<");
    expect(html).not.toContain("run");
    expect(html).not.toContain("data-now");
  });

  // Its lower part of the screen is outside the margin: a visitor can rest there and read it.
  it("shows the true number until the count starts", () => {
    const el = mount("548+");
    act(() => tell(below()));
    expect(el).not.toHaveClass("run");
    expect(el.dataset.now).toBeUndefined();
  });

  it("keeps the true number in the text while it counts", () => {
    const el = mount("548+");
    act(() => tell(below()));
    act(() => tell(onScreen()));
    expect(el).toHaveClass("run");
    expect(el.textContent).toBe("548+");
    expect(el.dataset.now).toBe("0+");

    pass(4);
    const half = parseInt(el.dataset.now!, 10);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(548);
    expect(el.textContent).toBe("548+");

    pass(40);
    expect(el).not.toHaveClass("run");
    expect(el.textContent).toBe("548+");
  });

  it("does not count a number that is on the screen at the start", () => {
    const el = mount(36);
    act(() => tell(onScreen()));
    act(() => tell(onScreen()));
    pass(2);
    expect(el).not.toHaveClass("run");
    expect(el.dataset.now).toBeUndefined();
  });

  // In the strip that the margin leaves out: seen by the visitor, not yet by the observer.
  it("does not count a number at the lower edge of the screen", () => {
    const el = mount(36);
    act(() => tell({ isIntersecting: false, top: window.innerHeight - 20 }));
    expect(el).not.toHaveClass("run");
  });

  // A row of the folded project list: it counts when "Show all" brings it below the screen.
  it("waits for a number without a box", () => {
    const el = mount(36);
    act(() => tell({ isIntersecting: false, top: 0, height: 0 }));
    act(() => tell(onScreen()));
    expect(el).toHaveClass("run");
  });

  it("takes the last of several entries", () => {
    const el = mount(36);
    act(() => tell(below(), onScreen()));
    expect(el).not.toHaveClass("run");
  });

  it("ignores a call that arrives after it left", () => {
    const view = render(<Num value={36} />);
    const el = view.container.firstElementChild as HTMLElement;
    const late = tell;
    view.unmount();
    act(() => late(below()));
    expect(el).not.toHaveClass("run");
  });

  it("never reads the layout", () => {
    const read = vi.spyOn(Element.prototype, "getBoundingClientRect");
    mount(36);
    act(() => tell(below()));
    act(() => tell(onScreen()));
    pass(40);
    expect(read).not.toHaveBeenCalled();
  });

  it("shows the number as soon as motion is switched off", () => {
    const el = mount(36);
    act(() => tell(below()));
    act(() => tell(onScreen()));
    act(() => setMotion(false));
    expect(el).not.toHaveClass("run");
    localStorage.clear();
  });

  it("does nothing while motion is off", () => {
    document.documentElement.classList.remove("live");
    mount(36);
    expect(observers).toBe(0);
  });
});
