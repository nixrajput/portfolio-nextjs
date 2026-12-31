import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HashScrollFix } from "./HashScrollFix";

const jumps = vi.fn();

function arrive(type: string) {
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([
    { type, name: location.href },
  ] as unknown as PerformanceEntryList);
  render(<HashScrollFix />);
}

beforeEach(() => {
  vi.useFakeTimers();
  location.hash = "#projects";
  document.body.innerHTML = '<div id="projects"></div>';
  Element.prototype.scrollIntoView = jumps;
  jumps.mockClear();
});

afterEach(() => {
  cleanup();
  delete window.moved;
  location.hash = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("HashScrollFix", () => {
  it("jumps to the section of the address", () => {
    arrive("navigate");
    expect(jumps).toHaveBeenCalled();
  });

  it.each(["reload", "back_forward"])("leaves a %s to the browser", (type) => {
    arrive(type);
    vi.advanceTimersByTime(1000);
    expect(jumps).not.toHaveBeenCalled();
  });

  it("does not pull back a visitor who has moved", () => {
    window.moved = true;
    arrive("navigate");
    expect(jumps).not.toHaveBeenCalled();
  });

  it("stops as soon as the visitor moves", () => {
    arrive("navigate");
    jumps.mockClear();
    window.moved = true;
    vi.advanceTimersByTime(1000);
    expect(jumps).not.toHaveBeenCalled();
  });
});
