import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { setMotion } from "@/lib/look";
import { Glow } from "./Glow";

type Seen = (entries: Partial<IntersectionObserverEntry>[]) => void;
let report: Seen = () => {};
const watched = new Set<Element>();

/** A block whose top is at the given place on the screen of 768 px. */
function block(top: number, className = "rise") {
  const el = document.createElement("p");
  el.className = className;
  el.getBoundingClientRect = () => ({ top, bottom: top + 40, left: 0 }) as DOMRect;
  return el;
}

beforeEach(() => {
  installMatchMedia();
  localStorage.clear();
  document.documentElement.className = "live";
  watched.clear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: Seen) {
        report = cb;
      }
      observe(el: Element) {
        watched.add(el);
      }
      unobserve(el: Element) {
        watched.delete(el);
      }
      disconnect() {
        watched.clear();
      }
    },
  );
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("Glow", () => {
  it("is four discs that a screen reader skips", () => {
    const { container } = render(<Glow />);
    const glow = container.querySelector("#glow")!;
    expect(glow).toHaveAttribute("aria-hidden", "true");
    expect(glow.querySelectorAll("i")).toHaveLength(4);
  });

  it("hides only a .rise that is below the screen, and shows it when it comes in", () => {
    const above = block(-500);
    const here = block(100);
    const below = block(2000);
    document.body.append(above, here, below);
    render(<Glow />);

    expect(above).not.toHaveClass("wait");
    expect(here).not.toHaveClass("wait");
    expect(below).toHaveClass("wait");

    report([{ target: below, isIntersecting: true, boundingClientRect: {} as DOMRectReadOnly }]);
    expect(below).not.toHaveClass("wait");
    expect(watched.has(below)).toBe(false);
  });

  it("shows what is left at the end of the page, where the observer does not look", () => {
    const last = block(2000);
    document.body.append(last);
    render(<Glow />);
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(5000);

    window.scrollY = 1000;
    fireEvent.scroll(window);
    expect(last).toHaveClass("wait");

    window.scrollY = 5000 - innerHeight;
    fireEvent.scroll(window);
    expect(last).not.toHaveClass("wait");
    window.scrollY = 0;
  });

  it("shows what a jump has passed, although the observer sends nothing for it", () => {
    const passed = block(2000);
    const ahead = block(9000);
    document.body.append(passed, ahead);
    render(<Glow />);
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(20000);
    passed.getBoundingClientRect = () => ({ top: -700, bottom: -660 }) as DOMRect;

    fireEvent.scroll(window);
    expect(passed).not.toHaveClass("wait");
    expect(ahead).toHaveClass("wait");
  });

  it("also takes a .rise that arrives later", async () => {
    render(<Glow />);
    const box = document.createElement("div");
    const late = block(2000);
    box.append(late);
    document.body.append(box);
    await vi.waitFor(() => expect(late).toHaveClass("wait"));
  });

  it("hides nothing without motion, and shows all when motion goes off", () => {
    const below = block(2000);
    document.body.append(below);
    render(<Glow />);
    expect(below).toHaveClass("wait");
    setMotion(false);
    expect(below).not.toHaveClass("wait");

    cleanup();
    document.body.append(block(3000));
    render(<Glow />);
    expect(document.querySelectorAll(".wait")).toHaveLength(0);
  });

  it("lets the liquid of .wet come in where the mouse comes in", () => {
    const link = block(100, "wet");
    link.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height: 40 }) as DOMRect;
    document.body.append(link);
    render(<Glow />);
    fireEvent.pointerOver(link, { pointerType: "mouse", clientX: 60, clientY: 30 });
    expect(link.style.getPropertyValue("--ex")).toBe("50.0px");
    expect(link.style.getPropertyValue("--ey")).toBe("10.0px");
  });

  it("puts a light under the mouse in a .lit, and takes it off outside", () => {
    const card = block(100, "lit");
    card.append("Card");
    document.body.append(card);
    render(<Glow />);
    fireEvent.pointerMove(card, { pointerType: "mouse", clientX: 5, clientY: 5 });
    const light = card.querySelector("i.lit-light")!;
    expect(light).toHaveClass("on");
    fireEvent.pointerMove(document.body, { pointerType: "mouse", clientX: 900, clientY: 5 });
    expect(light).not.toHaveClass("on");
  });
});
