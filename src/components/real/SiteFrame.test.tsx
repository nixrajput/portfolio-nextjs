import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SiteFrame } from "./SiteFrame";

let post: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const frame = () => screen.getByTitle<HTMLIFrameElement>("Your home page, small");
const show = (tagline: string) => <SiteFrame title="Your home page, small" draft={{ tagline }} />;

function hear(more: MessageEventInit = {}) {
  const init = { data: "preview-ready", origin: location.origin, source: frame().contentWindow };
  act(() => void dispatchEvent(new MessageEvent("message", { ...init, ...more })));
}

function open() {
  const view = render(show("one"));
  post = vi.fn();
  frame().contentWindow!.postMessage = post as Window["postMessage"];
  return view;
}

it("is a frame of the preview that takes no click and no focus", () => {
  open();
  expect(frame()).toHaveAttribute("src", "/preview");
  expect(frame()).toHaveAttribute("inert");
  expect(frame()).toHaveAttribute("tabindex", "-1");
});

it("sends the draft when the page is ready, and then the last change after 80 ms", () => {
  const { rerender } = open();
  expect(post).not.toHaveBeenCalled();
  hear();
  expect(post.mock.calls).toEqual([[{ tagline: "one" }, location.origin]]);
  act(() => void vi.advanceTimersByTime(80));
  post.mockClear();

  for (const text of ["two", "three", "four"]) {
    rerender(show(text));
    act(() => void vi.advanceTimersByTime(20));
  }
  expect(post).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(20));
  expect(post.mock.calls).toEqual([[{ tagline: "four" }, location.origin]]);
});

it("hears only its own frame", () => {
  open();
  hear({ origin: "https://evil.test" });
  hear({ source: window });
  hear({ data: { ready: true } });
  expect(post).not.toHaveBeenCalled();
});

it("says that the preview loads, and what to do when it does not come", () => {
  open();
  expect(screen.getByText("Loading the preview.")).toBeInTheDocument();
  act(() => void vi.advanceTimersByTime(15_000));
  expect(
    screen.getByText("We couldn't load the preview. Save your changes, then reload the page."),
  ).toBeInTheDocument();
  hear();
  expect(screen.queryByText(/preview/)).toBeNull();
});
