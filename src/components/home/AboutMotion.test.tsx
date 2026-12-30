import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMotion } from "@/lib/look";
import { installMatchMedia } from "@/test/matchMedia";
import { About, type AboutProfile } from "./About";

const profile: AboutProfile = {
  bio: "I build fast web apps.\n\nI love open source.",
  stats: { years: null, repos: null, stars: null, followers: null },
  name: "Ada Lovelace",
  avatarUrl: "/images/nikhil.png",
};

const resizes = new Set<() => void>();
let seen: (isIntersecting: boolean) => void;
let frames: FrameRequestCallback[] = [];
let now = 0;
let top = 0;

function pass(count: number) {
  for (let i = 0; i < count; i++) {
    const due = frames.splice(0);
    now += 50;
    act(() => due.forEach((frame) => frame(now)));
  }
}
const size = () => act(() => resizes.forEach((call) => call()));
const scrollTo = (place: number) => {
  top = place;
  act(() => void dispatchEvent(new Event("scroll")));
};

beforeEach(() => {
  installMatchMedia();
  resizes.clear();
  frames = [];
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
      unobserve() {}
      disconnect() {
        resizes.delete(this.call);
      }
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private call: IntersectionObserverCallback) {}
      observe(el: Element) {
        if (el.tagName !== "BUTTON") return;
        seen = (isIntersecting) =>
          this.call(
            [{ isIntersecting } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top, left: 700, height: 300 }) as DOMRect,
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(300);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1400);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(10_000);
  document.documentElement.classList.add("live");
});

afterEach(() => {
  cleanup();
  pass(2);
  document.documentElement.classList.remove("live");
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = () => {
  const { container } = render(<About profile={profile} />);
  size();
  return {
    bio: container.querySelector<HTMLElement>(".bio")!,
    edge: () => container.querySelector<HTMLElement>(".pic")!.getAttribute("style"),
  };
};

describe("AboutMotion", () => {
  it("inks the bio as it scrolls up", () => {
    const { bio } = mount();
    const ink = () => Number(bio.style.getPropertyValue("--p"));
    const words = bio.querySelectorAll(".w").length;
    expect(ink()).toBe(0);
    scrollTo(300);
    expect(ink()).toBeGreaterThan(0);
    expect(ink()).toBeLessThan(words);
    scrollTo(-200);
    expect(ink()).toBe(words + 1);
  });

  // With the later sections switched off, the last words cannot come high enough.
  it("inks the whole bio at the end of the page", () => {
    const { bio } = mount();
    window.scrollY = 10_000 - window.innerHeight;
    scrollTo(500);
    expect(Number(bio.style.getPropertyValue("--p"))).toBe(bio.querySelectorAll(".w").length + 1);
    window.scrollY = 0;
  });

  it("gives the bio back when motion is switched off", () => {
    const { bio } = mount();
    expect(bio).toHaveClass("scrub");
    act(() => setMotion(false));
    expect(bio).not.toHaveClass("scrub");
  });

  it("moves the portrait only while it is on the screen", () => {
    const { edge } = mount();
    act(() => seen(false));
    pass(3);
    expect(edge()).toBeNull();
    expect(frames).toHaveLength(0);

    act(() => seen(true));
    pass(3);
    const moving = edge();
    expect(moving).toContain("clip-path");
    pass(3);
    expect(edge()).not.toBe(moving);

    act(() => seen(false));
    pass(3);
    expect(frames).toHaveLength(0);
  });

  it("rests the portrait while it is open at full size", () => {
    const { edge } = mount();
    act(() => seen(true));
    pass(3);
    fireEvent.click(screen.getByRole("button", { name: /view portrait/i }));
    const still = edge();
    pass(3);
    expect(edge()).toBe(still);
  });
});
