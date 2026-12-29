import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnimatedStat } from "@/components/home/AnimatedStat";
import { Reveal } from "@/components/motion/Reveal";
import { installMatchMedia } from "@/test/matchMedia";

// Real framer-motion, no StrictMode and no act(): as in a production browser, the effects run
// after framer's first render. Development and act() both hid a reveal that never hid anything.
let root: Root;
let container: HTMLElement;

// Long enough for the render, the effects and a frame of framer's loop.
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));
let comeIntoView: () => void;

async function mount(text: string) {
  root.render(<Reveal>{text}</Reveal>);
  await settle();
  return container.firstChild as HTMLElement;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  installMatchMedia();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        comeIntoView = () =>
          this.callback(
            [{ isIntersecting: true, target } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  root.unmount();
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const at = (top: number) =>
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top } as DOMRect);

describe("useRevealBelowFold", () => {
  it("hides an element that is below the screen at mount", async () => {
    at(window.innerHeight + 100);
    const el = await mount("Below");
    await vi.waitFor(() => expect(el.style.opacity).toBe("0"), { timeout: 3000 });
  });

  it("leaves an element on the screen alone", async () => {
    at(10);
    expect((await mount("On screen")).style.opacity).not.toBe("0");
  });

  it("shows everything under reduced motion, which arrives after hydration", async () => {
    at(window.innerHeight + 100);
    installMatchMedia({ "(prefers-reduced-motion: reduce)": true });
    root.unmount();
    container.innerHTML = renderToString(<Reveal>Reduced</Reveal>);
    const onRecoverableError = vi.fn();
    root = hydrateRoot(container, <Reveal>Reduced</Reveal>, { onRecoverableError });
    await settle();
    expect((container.firstChild as HTMLElement).style.opacity).not.toBe("0");
    expect(onRecoverableError).not.toHaveBeenCalled();
  });

  it("counts a stat up from zero to the exact number once it comes into view", async () => {
    at(window.innerHeight + 100);
    root.render(<AnimatedStat value={120} label="Repos" />);
    const number = () => container.querySelector("span")?.textContent;
    await vi.waitFor(() => expect((container.firstChild as HTMLElement).style.opacity).toBe("0"));
    expect(number()).toBe("120+");

    const seen: (string | undefined)[] = [];
    new MutationObserver(() => seen.push(number())).observe(container, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    comeIntoView();

    await vi.waitFor(
      () => {
        expect(seen).toContain("0+");
        expect(number()).toBe("120+");
      },
      { timeout: 8000 },
    );
    expect(seen[0]).toBe("0+");
    expect(seen.length).toBeGreaterThan(2);
  }, 30_000);
});
