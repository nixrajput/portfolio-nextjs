import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readingTime, Voice, type VoiceView } from "@/components/testimonials/Voice";
import { setMotion } from "@/lib/look";
import { Testimonials } from "../Testimonials";

vi.mock("@/components/testimonials/SubmitTestimonialForm", () => ({
  SubmitTestimonialForm: () => <div data-testid="submit-form">Form</div>,
  TESTIMONIAL_FORM_ID: "submit-testimonial-form",
}));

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

  test("of several entries in one call of the observer, the last one counts", () => {
    live();
    const { container } = render(<Testimonials items={two} />);
    const entry = (top: number) => ({
      boundingClientRect: { top, bottom: top + 400, height: 400 },
      intersectionRect: { height: 0 },
    });
    const entries = [entry(100), entry(BELOW)] as unknown as IntersectionObserverEntry[];
    act(() => watchers.forEach((w) => w.cb(entries, {} as IntersectionObserver)));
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
    await userEvent.click(screen.getByRole("button", { name: "Share your experience" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  test("keeps the heading, the id and the button that opens the form", async () => {
    const { container } = render(<Testimonials items={two} />);
    expect(container.querySelector("section#testimonials h2")).toHaveTextContent("What people say");
    await userEvent.click(screen.getByRole("button", { name: "Share your experience" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("a return to the page", () => {
  /** A new document, with what the section showed when it was left. */
  async function back() {
    vi.resetModules();
    const fresh = {
      ...(await import("../Testimonials")),
      ...(await import("@/lib/look")),
    };
    history.replaceState({ "voices-left": { folded: true, at: 1, held: true, y: 500 } }, "");
    const scroll = vi.fn();
    vi.stubGlobal("scrollTo", scroll);
    const view = render(<fresh.Testimonials items={two} />);
    return { ...view, scroll, setMotion: fresh.setMotion };
  }
  afterEach(() => history.replaceState(null, ""));

  test("takes the shape and the place it had", async () => {
    live();
    const { container, scroll } = await back();
    expect(inert(container)).toEqual([true, false]);
    expect(box(container)).toHaveAttribute("data-held");
    expect(scroll).toHaveBeenCalledWith({ top: 500, behavior: "instant" });
  });

  test("with motion off, a later switch to on does not move the page", async () => {
    const { container, scroll, setMotion } = await back();
    act(() => setMotion(true));
    expect(inert(container)).toEqual([false, false]);
    expect(scroll).not.toHaveBeenCalled();
  });
});
