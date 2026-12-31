import { afterEach, expect, it, vi } from "vitest";
import { carry } from "../form/SentScene";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("live");
  document.body.replaceChildren();
});

it("thanks after 0.8 seconds and lands after 1.3, also with a few frames per second", () => {
  let now = 1000;
  let frames: FrameRequestCallback[] = [];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  const pass = (ms: number) => {
    now += ms;
    const due = frames;
    frames = [];
    due.forEach((frame) => frame(now));
  };
  document.documentElement.classList.add("live");
  const moved = vi.fn();
  carry(document.createElement("div"), document.createElement("button"), moved);

  pass(300);
  pass(300);
  expect(moved).not.toHaveBeenCalled();
  pass(300);
  expect(moved).toHaveBeenCalledOnce();
  expect(document.querySelector(".away")).not.toBeNull();
  pass(300);
  pass(300);
  expect(document.querySelector(".away")).toBeNull();
  expect(moved).toHaveBeenCalledOnce();
});
