import { afterEach, describe, expect, test, vi } from "vitest";
import { forgetDraft, keepDraft, readDraft } from "./draft";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

const KEY = "testimonial-draft";

describe("draft", () => {
  test("keeps the text and gives it back", () => {
    keepDraft({ name: "Ann", content: "Words", githubUrl: "ann" });
    expect(readDraft()).toEqual({ name: "Ann", content: "Words", githubUrl: "ann" });
    forgetDraft();
    expect(readDraft()).toBeNull();
  });

  test("never keeps the email address, the honeypot or anything else", () => {
    keepDraft({ name: "Ann", email: "ann@example.test", website: "bot", image: "data:x" });
    expect(sessionStorage.getItem(KEY)).toBe('{"name":"Ann"}');
  });

  test("blank answers leave nothing behind", () => {
    keepDraft({ name: "Ann" });
    keepDraft({ name: "  " });
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  test.each(["{", "null", '"text"', '{"name":5}', '{"email":"a@b.test"}'])(
    "stored %s gives nothing",
    (stored) => {
      sessionStorage.setItem(KEY, stored);
      expect(readDraft()).toBeNull();
    },
  );

  test("blocked storage does not break anything", () => {
    for (const method of ["getItem", "setItem", "removeItem"] as const)
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError");
      });
    expect(() => keepDraft({ name: "Ann" })).not.toThrow();
    expect(() => forgetDraft()).not.toThrow();
    expect(readDraft()).toBeNull();
  });
});
