import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMotion } from "@/lib/look";
import { installMatchMedia } from "@/test/matchMedia";
import { ExperienceMotion } from "./ExperienceMotion";

const resizes = new Set<() => void>();
let frames: FrameRequestCallback[] = [];
let now = 0;
let top = 0;

const pass = () => {
  for (let i = 0; i < 80; i++) {
    const due = frames.splice(0);
    now += 50;
    act(() => due.forEach((frame) => frame(now)));
  }
};
const scrollTo = (place: number) => {
  top = place;
  act(() => void dispatchEvent(new Event("scroll")));
  pass();
};

beforeEach(() => {
  installMatchMedia();
  resizes.clear();
  frames = [];
  // Below the screen.
  top = 2000;
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private call: () => void) {}
      observe() {
        resizes.add(this.call);
      }
      disconnect() {
        resizes.delete(this.call);
      }
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top, height: 606 }) as DOMRect,
  );
  // Three jobs, 200 px apart.
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return Number(this.dataset.at ?? 0);
  });
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(10_000);
  document.documentElement.classList.add("live");
});

afterEach(() => {
  cleanup();
  pass();
  window.scrollY = 0;
  document.documentElement.classList.remove("live");
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mount() {
  const { container } = render(
    <ExperienceMotion>
      {[0, 200, 400].map((at) => (
        <li key={at}>
          <div className="job" data-at={at}>
            <i className="bead" />
          </div>
        </li>
      ))}
    </ExperienceMotion>,
  );
  act(() => resizes.forEach((call) => call()));
  pass();
  return {
    fill: () => container.querySelector<HTMLElement>(".tube i")!.style.transform,
    full: () => [...container.querySelectorAll(".bead")].map((b) => b.classList.contains("full")),
  };
}

describe("ExperienceMotion", () => {
  it("fills the rail and its beads with the scroll", () => {
    const { fill, full } = mount();
    expect(fill()).toBe("translateY(-100%)");
    expect(full()).toEqual([false, false, false]);

    // Half way: 300 of 600 px.
    scrollTo(window.innerHeight * 0.62 - 6 - 300);
    expect(fill()).toBe("translateY(-50%)");
    expect(full()).toEqual([true, true, false]);

    scrollTo(-1000);
    expect(fill()).toBe("translateY(0%)");
    expect(full()).toEqual([true, true, true]);
  });

  // With the later sections switched off, the last job cannot come high enough.
  it("fills the rail at the end of the page", () => {
    const { fill, full } = mount();
    window.scrollY = 10_000 - window.innerHeight;
    scrollTo(300);
    expect(fill()).toBe("translateY(0%)");
    expect(full()).toEqual([true, true, true]);
  });

  it("gives the rail back when motion is switched off", () => {
    const { fill, full } = mount();
    scrollTo(-1000);
    act(() => setMotion(false));
    expect(fill()).toBe("");
    expect(full()).toEqual([false, false, false]);
  });
});
