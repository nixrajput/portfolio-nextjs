import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { usePalette } from "./usePalette";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.palette;
});

test("a choice is on <html> at once, for the view transition that takes its picture", () => {
  const { result } = renderHook(() => usePalette());
  // Not inside act(): no effect has run yet when the attribute is read.
  result.current.setPalette("ember");
  expect(document.documentElement.dataset.palette).toBe("ember");
});

test("a choice holds when the browser refuses to store it", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const { result } = renderHook(() => usePalette());
  act(() => result.current.setPalette("verdant"));
  expect(result.current.palette).toBe("verdant");
  expect(document.documentElement.dataset.palette).toBe("verdant");
});
