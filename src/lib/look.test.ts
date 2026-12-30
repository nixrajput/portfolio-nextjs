import { renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { useLiquid } from "@/hooks/useLiquid";
import { installMatchMedia } from "@/test/matchMedia";
import { isLive, onMotion, setMotion } from "./look";

const REDUCE = "(prefers-reduced-motion: reduce)";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("live");
  installMatchMedia();
});

test("a saved choice wins over reduced motion", () => {
  installMatchMedia({ [REDUCE]: true });
  setMotion(true);
  expect(isLive()).toBe(true);
  expect(localStorage.getItem("motion")).toBe("on");
});

test("listeners hear a change until they leave", () => {
  const listener = vi.fn();
  const off = onMotion(listener);
  setMotion(false);
  expect(localStorage.getItem("motion")).toBe("off");
  off();
  setMotion(true);
  expect(listener).toHaveBeenCalledTimes(1);
});

test("the system setting is followed only while nothing is saved", () => {
  const media = installMatchMedia();
  const listener = vi.fn();
  const off = onMotion(listener);
  const calm = media.mock.results[0].value;
  const change = calm.addEventListener.mock.calls[0][1] as () => void;
  calm.matches = false;
  change();
  expect(isLive()).toBe(true);
  calm.matches = true;
  change();
  expect(isLive()).toBe(false);
  localStorage.setItem("motion", "on");
  change();
  expect(isLive()).toBe(false);
  expect(listener).toHaveBeenCalledTimes(2);
  off();
  expect(calm.removeEventListener).toHaveBeenCalledWith("change", change);
});

test("the choice holds when storage is blocked", () => {
  const media = installMatchMedia();
  const off = onMotion(() => {});
  const change = media.mock.results[0].value.addEventListener.mock.calls[0][1] as () => void;
  const blocked = () => {
    throw new Error("blocked");
  };
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
  const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
  setMotion(false);
  change();
  expect(isLive()).toBe(false);
  write.mockRestore();
  read.mockRestore();
  off();
});

test("useLiquid runs while motion is on and cleans up when it goes off or leaves", () => {
  const end = vi.fn();
  const start = vi.fn(() => end);
  const ref = { current: document.createElement("div") };
  setMotion(false);
  const { unmount } = renderHook(() => useLiquid(ref, start));
  expect(start).not.toHaveBeenCalled();
  setMotion(true);
  setMotion(true);
  expect(start).toHaveBeenCalledExactlyOnceWith(ref.current);
  setMotion(false);
  expect(end).toHaveBeenCalledTimes(1);
  setMotion(true);
  unmount();
  expect(end).toHaveBeenCalledTimes(2);
  setMotion(false);
  setMotion(true);
  expect(start).toHaveBeenCalledTimes(2);
});
