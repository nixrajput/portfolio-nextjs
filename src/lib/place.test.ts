import { afterEach, describe, expect, it, vi } from "vitest";
import { keep, kept, NOTE_MOVES, returned } from "./place";

const navigation = (type: string) =>
  vi
    .spyOn(performance, "getEntriesByType")
    .mockReturnValue([{ type, name: location.href }] as unknown as PerformanceEntryList);

afterEach(() => {
  delete window.moved;
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("the place of the visitor", () => {
  it("is noted by the script in the head", () => {
    // React does not run a script it renders: the test runs it as the parser would.
    new Function(NOTE_MOVES)();
    expect(window.moved).toBe(false);
    window.dispatchEvent(new Event("wheel"));
    expect(window.moved).toBe(true);
  });

  it("is given back on a reload or a step back only", () => {
    keep("list", { y: 5 });
    for (const type of ["reload", "back_forward"]) {
      navigation(type);
      expect(kept("list")).toEqual({ y: 5 });
    }
    navigation("navigate");
    expect(kept("list")).toBeNull();
  });

  it("is neither written nor read in the preview of the admin panel", () => {
    navigation("reload");
    keep("list", { y: 5 });
    const before = { ...sessionStorage };
    history.replaceState(null, "", "/preview");
    try {
      expect(returned()).toBe(false);
      expect(kept("list")).toBeNull();
      keep("list", { y: 9 });
      expect({ ...sessionStorage }).toEqual(before);
    } finally {
      history.replaceState(null, "", "/");
    }
  });
});
