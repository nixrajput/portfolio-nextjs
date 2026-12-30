import { afterEach, expect, test, vi } from "vitest";
import { spreadFrom } from "./spread";

afterEach(() => {
  document.documentElement.classList.remove("live");
  Reflect.deleteProperty(document, "startViewTransition");
});

const transitions = () => {
  const start = vi.fn((change: () => void) => {
    change();
    return { ready: new Promise<void>(() => {}), finished: Promise.resolve() };
  });
  Object.defineProperty(document, "startViewTransition", { configurable: true, value: start });
  return start;
};

test("the change happens at once without motion", () => {
  const start = transitions();
  const change = vi.fn();
  spreadFrom(1, 1, change);
  expect(change).toHaveBeenCalledOnce();
  expect(start).not.toHaveBeenCalled();
});

test("with motion the change happens inside a view transition", () => {
  const start = transitions();
  document.documentElement.classList.add("live");
  const change = vi.fn();
  spreadFrom(1, 1, change);
  expect(start).toHaveBeenCalledOnce();
  expect(change).toHaveBeenCalledOnce();
});
