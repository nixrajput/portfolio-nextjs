import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { setMotion } from "@/lib/look";
import { FUNDING_DRAWINGS, SERVICE_DRAWINGS } from "@/lib/schemas";
import ArtMotion from "./ArtMotion";
import FundingDrawing from "./FundingDrawing";
import ProjectArt from "./ProjectArt";
import ServiceDrawing from "./ServiceDrawing";

const art = (picture: Parameters<typeof ProjectArt>[0]["picture"], language = "Rust") =>
  render(<ProjectArt picture={picture} title="siphon" language={language} sizes="50vw" />).container
    .firstElementChild as HTMLElement;

describe("ProjectArt", () => {
  test("a drawing stands right in the box, with the colour of the language", () => {
    const box = art({ type: "svg", svg: '<svg data-loop="5"></svg>' });
    expect(box.className).toBe("art");
    expect(box.querySelector(":scope > svg")).not.toBeNull();
    expect(box.style.getPropertyValue("--art-lang")).toBe("#dea584");
  });

  test("screen readers skip a drawing, whatever it says about itself", () => {
    const box = art({ type: "svg", svg: "<svg><text>words of an upload</text></svg>" });
    expect(box.getAttribute("aria-hidden")).toBe("true");
    expect(art({ type: "plain" }).hasAttribute("aria-hidden")).toBe(false);
  });

  test("a cover is an image without a name", () => {
    const img = art({ type: "cover", src: "https://nixrajput.com/a.png" }).querySelector("img")!;
    expect(img.className).toBe("cover");
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("sizes")).toBe("50vw");
  });

  test("a plain tile says the name and the language", () => {
    expect(art({ type: "plain" }).querySelector(".plain")!.textContent).toBe("siphonRust");
    expect(art({ type: "plain" }, "").querySelector(".plain")!.textContent).toBe("siphon");
  });

  test("a drawing that comes later shows the plain tile until then", () => {
    const box = art({ type: "later" }, "Zz");
    expect(box.querySelector(".plain")!.textContent).toBe("siphonZz");
    expect(box.getAttribute("style")).toBeNull();
  });
});

const idsOf = (root: ParentNode) => [...root.querySelectorAll("[id]")].map((el) => el.id);
const linksOf = (root: Element) =>
  [...root.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);

describe.each([
  ["service", SERVICE_DRAWINGS, ServiceDrawing],
  ["funding", FUNDING_DRAWINGS, FundingDrawing],
] as const)("%s drawings", (_, names, Drawing) => {
  test("each one twice on a page has its own ids, and every link stays inside it", () => {
    const { container } = render(
      <>
        {[...names, ...names].map((name, i) => (
          <Drawing key={i} drawing={name} />
        ))}
      </>,
    );
    const drawings = [...container.querySelectorAll(":scope > svg")];
    expect(drawings).toHaveLength(names.length * 2);
    expect(new Set(idsOf(container)).size).toBe(idsOf(container).length);
    for (const svg of drawings) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      for (const id of linksOf(svg)) expect(idsOf(svg)).toContain(id);
    }
  });

  test("no drawing, or one that is gone, shows the first", () => {
    const html = (drawing: string | null) =>
      render(<Drawing drawing={drawing} />).container.innerHTML.replace(/_r_\w+_/g, "");
    expect(html(null)).toBe(html(names[0]!));
    expect(html("constructor")).toBe(html(names[0]!));
  });
});

describe("ArtMotion", () => {
  let observers: { callback: IntersectionObserverCallback; seen: Element[] }[] = [];
  const enter = (els: Element[], isIntersecting = true) =>
    act(() => {
      for (const o of observers)
        o.callback(
          els
            .filter((el) => o.seen.includes(el))
            .map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry),
          o as unknown as IntersectionObserver,
        );
    });
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const playing = (root: Element) => [...root.querySelectorAll(".play")].map((el) => el.id);

  beforeEach(() => {
    vi.useFakeTimers();
    observers = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        seen: Element[] = [];
        constructor(public callback: IntersectionObserverCallback) {
          observers.push(this);
        }
        observe(el: Element) {
          this.seen.push(el);
        }
        disconnect() {
          this.seen = [];
        }
      },
    );
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    document.documentElement.classList.add("live");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.documentElement.classList.remove("live");
    localStorage.clear();
  });

  const card = (id: string) => (
    <div data-card={id} key={id}>
      <h3>{id}</h3>
      <div className="art" id={id} dangerouslySetInnerHTML={{ __html: '<svg data-loop="2"/>' }} />
    </div>
  );

  test("one picture at a time, then the next, and the one under the mouse first", async () => {
    const { container } = render(
      <ArtMotion>
        {card("a")}
        {card("b")}
        <svg className="sv" id="s" />
        <svg className="sv" id="t" />
      </ArtMotion>,
    );
    const [a, b, s, t] = ["a", "b", "s", "t"].map((id) => container.querySelector(`#${id}`)!);
    enter([a!, b!, s!, t!]);
    await wait(300);
    // Every service drawing in view runs; of the project drawings only one.
    expect(playing(container)).toEqual(["a", "s", "t"]);

    await wait(2000);
    expect(playing(container)).toEqual(["b", "s", "t"]);

    const over = new MouseEvent("pointerover", { bubbles: true });
    Object.assign(over, { pointerType: "mouse" });
    act(() => void container.querySelector("h3")!.dispatchEvent(over));
    expect(playing(container)).toEqual(["a", "s", "t"]);
    await wait(2100);
    expect(playing(container)).toEqual(["a", "s", "t"]);

    enter([s!], false);
    expect(playing(container)).toEqual(["a", "t"]);

    act(() => setMotion(false));
    expect(playing(container)).toEqual([]);
    await wait(10_000);
    expect(playing(container)).toEqual([]);
  });

  test("a picture that leaves the view stops", async () => {
    const { container } = render(<ArtMotion>{card("a")}</ArtMotion>);
    const a = container.querySelector("#a")!;
    enter([a]);
    await wait(300);
    expect(playing(container)).toEqual(["a"]);
    enter([a], false);
    expect(playing(container)).toEqual([]);
  });

  test("a picture that comes later is found", async () => {
    const { container, rerender } = render(<ArtMotion>{card("a")}</ArtMotion>);
    rerender(
      <ArtMotion>
        {card("a")}
        {card("b")}
      </ArtMotion>,
    );
    await wait(0);
    enter([container.querySelector("#b")!]);
    await wait(300);
    expect(playing(container)).toEqual(["b"]);
  });

  const point = (el: Element, pointerType = "mouse") => {
    const event = new MouseEvent("pointerover", { bubbles: true });
    Object.assign(event, { pointerType });
    act(() => void el.dispatchEvent(event));
  };
  const show = async (...cards: React.ReactNode[]) => {
    const { container } = render(<ArtMotion>{cards}</ArtMotion>);
    return { container, arts: [...container.querySelectorAll(".art")] };
  };

  test("the picture nearest to the middle starts", async () => {
    const { container, arts } = await show(card("top"), card("middle"));
    const at = (top: number) => () => ({ top, bottom: top + 100, left: 0 }) as DOMRect;
    arts[0]!.getBoundingClientRect = at(0);
    arts[1]!.getBoundingClientRect = at(window.innerHeight / 2 - 50);
    enter(arts);
    await wait(300);
    expect(playing(container)).toEqual(["middle"]);
  });

  test("nothing starts while the page moves", async () => {
    const { container, arts } = await show(card("a"));
    enter(arts);
    await wait(150);
    act(() => void window.dispatchEvent(new Event("scroll")));
    await wait(150);
    expect(playing(container)).toEqual([]);
    await wait(100);
    expect(playing(container)).toEqual(["a"]);
  });

  test("a hidden tab starts nothing until it shows again", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { container, arts } = await show(card("a"));
    enter(arts);
    await wait(2000);
    expect(playing(container)).toEqual([]);
    hidden.mockReturnValue(false);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await wait(300);
    expect(playing(container)).toEqual(["a"]);
    hidden.mockRestore();
  });

  test("the page stands still behind an open dialog", async () => {
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.open = true;
    const { container, arts } = await show(card("a"));
    enter(arts);
    await wait(2000);
    expect(playing(container)).toEqual([]);
    dialog.remove();
    await wait(1100);
    expect(playing(container)).toEqual(["a"]);
  });

  test("a box without a drawing never plays and stops no other", async () => {
    const plain = (
      <div data-card="plain" key="plain">
        <div className="art" id="plain">
          <div className="plain" />
        </div>
      </div>
    );
    const { container, arts } = await show(plain, card("a"));
    enter(arts);
    await wait(300);
    expect(playing(container)).toEqual(["a"]);
    point(arts[0]!);
    expect(playing(container)).toEqual(["a"]);
  });

  test("a finger does not take over as the mouse does", async () => {
    const { container, arts } = await show(card("a"), card("b"));
    enter(arts);
    await wait(300);
    const first = playing(container);
    point(arts[1]!, "touch");
    expect(playing(container)).toEqual(first);
    point(arts[1]!);
    expect(playing(container)).toEqual(["b"]);
  });
});
