import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readingTime, Voice, type VoiceView } from "@/components/testimonials/Voice";
import { setMotion } from "@/lib/look";
import { Testimonials } from "../Testimonials";

vi.mock("@/components/testimonials/SubmitTestimonialForm", () => ({
  SubmitTestimonialForm: () => <div data-testid="submit-form">Form</div>,
  growFrom: () => {},
}));

// False: the page came as HTML from the server, as on a first visit.
const { mounted } = vi.hoisted(() => ({ mounted: vi.fn(() => false) }));
vi.mock("@/hooks/useMounted", () => ({ useMounted: mounted }));

const voice = (id: string, more: Partial<VoiceView> = {}) => ({
  id,
  name: `Name ${id}`,
  relationship: "Colleague",
  content: `Words of ${id}.`,
  imageUrl: null,
  links: [],
  ...more,
});
const two = [voice("one"), voice("two")];

/** The observers of the section, so that a test can say where it stands on the screen. */
let watchers: { cb: IntersectionObserverCallback; on: boolean }[] = [];
const place = (top: number, seen = 0) =>
  act(() => {
    // The card reaches 26px above and below the words that the observer watches.
    for (const card of document.querySelectorAll(".voices"))
      card.getBoundingClientRect = () => ({ top: top - 26, bottom: top + 426 }) as DOMRect;
    const entry = {
      boundingClientRect: { top, bottom: top + 400, height: 400 },
      intersectionRect: { height: seen },
      isIntersecting: seen > 0,
    } as unknown as IntersectionObserverEntry;
    // Also the ones that were disconnected: WebKit and Firefox can still call them.
    for (const w of watchers) w.cb([entry], {} as IntersectionObserver);
  });
const BELOW = 2000;

beforeEach(() => {
  watchers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      w: (typeof watchers)[number];
      constructor(cb: IntersectionObserverCallback) {
        this.w = { cb, on: true };
        watchers.push(this.w);
      }
      observe() {}
      unobserve() {}
      disconnect() {
        this.w.on = false;
      }
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  document.documentElement.classList.remove("live");
  localStorage.clear();
  sessionStorage.clear();
});

const live = () => document.documentElement.classList.add("live");
const box = (c: HTMLElement) => c.querySelector<HTMLElement>(".voices")!;
const inert = (c: HTMLElement) =>
  Array.from(c.querySelectorAll(".say"), (el) => el.hasAttribute("inert"));
const names = () => screen.queryByRole("group", { name: "Choose whose words to read" });
const next = () => screen.getByRole("button", { name: "Next testimonial" });
const shown = (c: HTMLElement) => c.querySelector(".say[data-on] strong")?.textContent;

test("reading time is 2 s and 0.26 s for each word", () => {
  expect(readingTime("one two three four")).toBeCloseTo(3.04);
  expect(readingTime("  one\n\ntwo\r\n")).toBeCloseTo(2.52);
});

describe("Voice", () => {
  test("shows the words with their line breaks, the name and the initials", () => {
    const { container } = render(
      <Voice voice={voice("x", { name: "Jane Doe", content: "A <b> & c\r\n\r\nnext  line " })} />,
    );
    expect(container.querySelector("blockquote")!.textContent).toBe("A <b> & c\n\nnext  line");
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("Colleague")).toBeInTheDocument();
    expect(screen.getByText("JD")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  test("shows the photo in place of the initials", () => {
    const { container } = render(<Voice voice={voice("x", { imageUrl: "/a.webp" })} />);
    expect(container.querySelector(".who-drop img")).toHaveAttribute("src", "/a.webp");
    expect(container.querySelector(".who-drop b")).toBeNull();
  });

  test("a photo that does not load gives way to the initials", () => {
    const photo = (url: string) => (
      <Voice voice={voice("x", { name: "Jane Doe", imageUrl: url })} />
    );
    const { container, rerender } = render(photo("/gone.webp"));
    fireEvent.error(container.querySelector(".who-drop img")!);
    expect(container.querySelector(".who-drop img")).toBeNull();
    expect(screen.getByText("JD")).toBeInTheDocument();
    // Another address gets its own try.
    rerender(photo("/new.webp"));
    expect(container.querySelector(".who-drop img")).toHaveAttribute("src", "/new.webp");
  });

  test("a photo that failed before the script arrived gives way too", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    const { container } = render(<Voice voice={voice("x", { imageUrl: "/gone.webp" })} />);
    expect(container.querySelector(".who-drop img")).toBeNull();
    vi.restoreAllMocks();
  });

  test("gives each link a name with the person", () => {
    const links = (["linkedin", "github", "x", "instagram", "website"] as const).map((kind) => ({
      kind,
      url: `https://example.test/${kind}`,
    }));
    render(<Voice voice={voice("x", { name: "Bob", links })} />);
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("aria-label"))).toEqual([
      "LinkedIn: Bob",
      "GitHub: Bob",
      "X: Bob",
      "Instagram: Bob",
      "Website: Bob",
    ]);
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("target", "_blank");
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("rel", "noopener noreferrer");
  });
});

describe("Testimonials", () => {
  test("without motion every voice shows and there are no controls", () => {
    const { container } = render(<Testimonials items={two} />);
    place(BELOW);
    expect(inert(container)).toEqual([false, false]);
    expect(names()).toBeNull();
    expect(screen.queryByRole("button", { name: "Next testimonial" })).toBeNull();
  });

  test("below the screen the voices fold to one, and the others are inert", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    expect(inert(container)).toEqual([false, false]);
    place(BELOW);
    expect(inert(container)).toEqual([false, true]);
    expect(names()).toBeInTheDocument();
    expect(box(container)).toHaveAttribute("data-say", "wait");
    expect(box(container).style.getPropertyValue("--read")).toBe(
      `${readingTime("Words of one.")}s`,
    );
    place(100, 400);
    expect(box(container)).toHaveAttribute("data-say", "said");
    expect(box(container)).toHaveAttribute("data-near");
  });

  test("a section that the browser builds itself is folded from its first frame", () => {
    live();
    mounted.mockReturnValueOnce(true);
    const { container } = render(<Testimonials items={two} />);
    expect(inert(container)).toEqual([false, true]);
    expect(names()).toBeInTheDocument();
    expect(box(container)).not.toHaveAttribute("data-say", "wait");
  });

  test("without motion it is not folded there either", () => {
    mounted.mockReturnValueOnce(true);
    const { container } = render(<Testimonials items={two} />);
    expect(inert(container)).toEqual([false, false]);
  });

  test("voices that the visitor sees stay as they are", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    place(100, 400);
    expect(inert(container)).toEqual([false, false]);
    expect(names()).toBeNull();
    // Scrolled past: now nothing that shows can jump.
    place(-900);
    expect(inert(container)).toEqual([false, true]);
    expect(box(container)).not.toHaveAttribute("data-say");
  });

  test("voices above the screen fold when the scroll has come to rest", () => {
    vi.useFakeTimers();
    live();
    const { container } = render(<Testimonials items={two} />);
    fireEvent.scroll(window);
    place(-900);
    expect(inert(container)).toEqual([false, false]);
    vi.advanceTimersByTime(200);
    place(-900);
    expect(inert(container)).toEqual([false, true]);
    vi.useRealTimers();
  });

  test("of several entries in one call of the observer, the last one counts", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    place(BELOW);
    const entry = (seen: number) => ({
      boundingClientRect: { height: 400 },
      intersectionRect: { height: seen },
    });
    const entries = [entry(0), entry(400)] as unknown as IntersectionObserverEntry[];
    act(() => watchers.forEach((w) => w.cb(entries, {} as IntersectionObserver)));
    expect(box(container)).toHaveAttribute("data-say", "said");
  });

  test("voices stay while a rim of the card is on the screen", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    // The words are above the screen, the rim of the card is not yet.
    place(-410);
    expect(inert(container)).toEqual([false, false]);
    place(window.innerHeight + 10);
    expect(inert(container)).toEqual([false, false]);
    place(-426);
    expect(inert(container)).toEqual([false, true]);
  });

  test("a choice of the visitor stops the change and is announced", async () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    place(BELOW);
    const talk = container.querySelector(".talk")!;
    expect(talk).toHaveAttribute("aria-live", "off");
    expect(box(container)).not.toHaveAttribute("data-held");

    fireEvent.click(next());
    expect(talk).toHaveAttribute("aria-live", "polite");
    expect(box(container)).toHaveAttribute("data-held");
    await waitFor(() => expect(shown(container)).toBe("Name two"));
    expect(inert(container)).toEqual([true, false]);

    fireEvent.click(next());
    expect(shown(container)).toBe("Name one");
    fireEvent.click(screen.getByRole("button", { name: "Testimonial before" }));
    expect(shown(container)).toBe("Name two");
    fireEvent.click(screen.getByRole("button", { name: "Name one" }));
    expect(shown(container)).toBe("Name one");
    expect(screen.getByRole("button", { name: "Name one" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Name two" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  test("the end of the time of the chosen name brings the next voice", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    place(BELOW);
    const time = () => container.querySelector(".pill .time")!;
    const end = (el: Element, animationName: string) =>
      act(() => {
        // jsdom has no AnimationEvent, so React listens for the prefixed name there.
        for (const type of ["animationend", "webkitAnimationEnd"])
          el.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { animationName }));
      });
    end(container.querySelector(".who > .opt .time")!, "voice-time-a");
    end(time(), "voice-land");
    expect(shown(container)).toBe("Name one");
    end(time(), "voice-time-a");
    expect(shown(container)).toBe("Name two");
    expect(box(container)).toHaveAttribute("data-tock", "1");
    end(time(), "voice-time-b");
    expect(shown(container)).toBe("Name one");
    expect(box(container)).toHaveAttribute("data-tock", "0");
  });

  test("motion off brings every voice back, and on folds them again", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    place(BELOW);
    act(() => setMotion(false));
    expect(inert(container)).toEqual([false, false]);
    expect(names()).toBeNull();
    expect(container.querySelector(".pill")).toBeNull();
    // A late call of the observer that was disconnected changes nothing.
    place(BELOW);
    expect(inert(container)).toEqual([false, false]);
    act(() => setMotion(true));
    place(BELOW);
    expect(inert(container)).toEqual([false, true]);
  });

  test("a hidden tab stops the time", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    place(BELOW);
    place(100, 400);
    const hide = (hidden: boolean) => {
      vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
      fireEvent(document, new Event("visibilitychange"));
    };
    hide(true);
    expect(box(container)).not.toHaveAttribute("data-near");
    hide(false);
    expect(box(container)).toHaveAttribute("data-near");
    vi.restoreAllMocks();
  });

  test("the voice that holds the focus is the one that stays", () => {
    live();
    const links = [{ kind: "github" as const, url: "https://example.test/two" }];
    const { container } = render(<Testimonials items={[voice("one"), voice("two", { links })]} />);
    screen.getByRole("link", { name: "GitHub: Name two" }).focus();
    place(-900);
    expect(shown(container)).toBe("Name two");
    expect(screen.getByRole("link", { name: "GitHub: Name two" })).toHaveFocus();
  });

  test("one testimonial has no arrows and no timer", () => {
    live();
    const { container } = render(<Testimonials items={[voice("one")]} />);
    place(BELOW);
    expect(shown(container)).toBe("Name one");
    expect(names()).toBeNull();
    expect(screen.queryByRole("button", { name: /testimonial/i })).toBeNull();
    expect(container.querySelector(".time")).toBeNull();
  });

  test("none shows the invitation and no card", async () => {
    const { container } = render(<Testimonials items={[]} />);
    expect(screen.getByText("No testimonials yet.")).toBeInTheDocument();
    expect(
      screen.getByText("Know me from school, work, or life? Be the first to share."),
    ).toBeInTheDocument();
    expect(container.querySelector(".voices")).toBeNull();
    await userEvent.click(screen.getByRole("link", { name: "Share your experience" }));
    // The form loads at the click.
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  test("keeps the heading, the id and the button that opens the form", async () => {
    const { container } = render(<Testimonials items={two} />);
    expect(container.querySelector("section#testimonials h2")).toHaveTextContent("What people say");
    await userEvent.click(screen.getByRole("link", { name: "Share your experience" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("a return to the page", () => {
  const came = (type: string, name = location.href) =>
    vi
      .spyOn(performance, "getEntriesByType")
      .mockReturnValue([{ type, name } as unknown as PerformanceEntry]);
  /** The history entry the page is on. */
  const entry = (key: string) => vi.stubGlobal("navigation", { currentEntry: { key } });
  const left = (key = "a") =>
    sessionStorage.setItem(
      `voices-left ${key}`,
      JSON.stringify({ folded: true, at: 1, held: true, y: 500 }),
    );
  /** A new document. */
  async function back() {
    vi.resetModules();
    const fresh = {
      ...(await import("../Testimonials")),
      ...(await import("@/lib/look")),
    };
    const scroll = vi.fn();
    vi.stubGlobal("scrollTo", scroll);
    const view = render(<fresh.Testimonials items={two} />);
    return { ...view, scroll, setMotion: fresh.setMotion };
  }
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.moved;
  });

  test.each(["reload", "back_forward"])("%s: the voice and the place come back", async (type) => {
    live();
    came(type);
    entry("a");
    left();
    const { container, scroll } = await back();
    expect(inert(container)).toEqual([true, false]);
    expect(box(container)).toHaveAttribute("data-held");
    expect(scroll).toHaveBeenCalledWith({ top: 500, behavior: "instant" });
  });

  test("leaving keeps them for this history entry", async () => {
    live();
    entry("a");
    const { container } = await back();
    place(BELOW);
    fireEvent.click(next());
    await waitFor(() => expect(shown(container)).toBe("Name two"));
    vi.spyOn(window, "scrollY", "get").mockReturnValue(1234);
    fireEvent(window, new Event("pagehide"));
    expect(JSON.parse(sessionStorage.getItem("voices-left a")!)).toEqual({
      folded: true,
      at: 1,
      held: true,
      y: 1234,
    });
    expect(history.state).toBeNull();
  });

  test.each([
    ["a new visit", "navigate", "a"],
    ["another history entry", "back_forward", "b"],
  ])("%s takes nothing", async (_, type, key) => {
    live();
    came(type);
    entry(key);
    left("a");
    const { container, scroll } = await back();
    expect(inert(container)).toEqual([false, false]);
    expect(scroll).not.toHaveBeenCalled();
  });

  test("a browser without entry keys still keeps them", async () => {
    live();
    came("reload");
    vi.stubGlobal("navigation", undefined);
    left("");
    const { container } = await back();
    expect(inert(container)).toEqual([true, false]);
  });

  test("without entry keys, a later visit from another page takes nothing", async () => {
    live();
    came("reload", new URL("/testimonials/new", location.href).href);
    vi.stubGlobal("navigation", undefined);
    left("");
    const { container, scroll } = await back();
    expect(inert(container)).toEqual([false, false]);
    expect(scroll).not.toHaveBeenCalled();
  });

  test("a visitor who has moved already is not pulled back", async () => {
    live();
    came("reload");
    entry("a");
    left();
    window.moved = true;
    const { container, scroll } = await back();
    // The voices can be on the screen: they stay as they are until the observer finds them off it.
    expect(inert(container)).toEqual([false, false]);
    place(-900);
    expect(inert(container)).toEqual([true, false]);
    expect(scroll).not.toHaveBeenCalled();
  });

  test("voices below the screen take their shape without moving that visitor", async () => {
    live();
    came("reload");
    entry("a");
    left();
    window.moved = true;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
    const { container, scroll } = await back();
    expect(inert(container)).toEqual([true, false]);
    expect(scroll).not.toHaveBeenCalled();
  });

  test("with motion off, a later switch to on does not move the page", async () => {
    came("reload");
    entry("a");
    left();
    const { container, scroll, setMotion } = await back();
    act(() => setMotion(true));
    expect(inert(container)).toEqual([false, false]);
    expect(scroll).not.toHaveBeenCalled();
  });
});
