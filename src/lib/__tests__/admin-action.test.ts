// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { attempt, read } from "@/lib/admin-action";
import { errorKind, GoneError, InvalidError, SignedOutError } from "@/lib/admin-error";
import { skillInsertSchema, taglineInsertSchema } from "@/lib/schemas";

const thrown = (error: unknown) => async () => {
  throw error;
};

afterEach(() => vi.restoreAllMocks());

describe("attempt", () => {
  it.each([
    [new SignedOutError(), "signed-out", "You are signed out. Log in again to go on."],
    [new GoneError(), "gone", "This entry no longer exists."],
    [new InvalidError("Use a smaller SVG."), "invalid", "Use a smaller SVG."],
  ])("answers %o as a value", async (error, kind, message) => {
    expect(await attempt(thrown(error))).toEqual({ ok: false, kind, message });
  });

  it("logs an unexpected error and never sends its text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const cause = new Error("password for user zz failed");
    expect(await attempt(thrown(cause))).toEqual({
      ok: false,
      kind: "server",
      message: "Something went wrong. Try again.",
    });
    expect(log).toHaveBeenCalledWith(expect.any(String), cause);
  });

  it("keeps the message of a rule, and words the others plainly", async () => {
    const long = () => read(taglineInsertSchema, { text: "x".repeat(41) });
    expect(await attempt(async () => void long())).toMatchObject({
      kind: "invalid",
      message: "Use up to 40 characters.",
    });
    const empty = () => read(skillInsertSchema, { name: "a", iconPath: "", category: "c" });
    expect(await attempt(async () => void empty())).toMatchObject({
      kind: "invalid",
      message: "Check the icon.",
    });
  });

  it("names a repository that is already there", async () => {
    const cause = { code: "23505", table_name: "projects" };
    expect(await attempt(thrown(Object.assign(new Error("Failed query"), { cause })))).toEqual({
      ok: false,
      kind: "invalid",
      message: "A project with this repository already exists.",
    });
  });
});

describe("errorKind", () => {
  it("reads the kind of an answer, and takes a failed request as offline", () => {
    expect(errorKind({ ok: false, kind: "gone", message: "" })).toBe("gone");
    expect(errorKind(new TypeError("Load failed"))).toBe("offline");
    expect(errorKind(new Error("boom"))).toBe("server");
  });
});
