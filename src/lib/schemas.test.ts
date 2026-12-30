import { describe, it, expect } from "vitest";
import {
  fundingLinkInsertSchema,
  projectInsertSchema,
  serviceInsertSchema,
  taglineInsertSchema,
} from "./schemas";

const base = { repo: "my-repo", title: "My Repo" };

describe("projectInsertSchema media URLs", () => {
  // These fields render as an <img src>, and z.string().url() accepts javascript: and data:
  // where z.httpUrl() does not. The rest of this file already uses httpUrl(); these two
  // originally did not, so the difference is asserted rather than assumed.
  const hostile = [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "file:///etc/passwd",
  ];

  it.each(hostile)("rejects %s as a coverImage", (url) => {
    expect(projectInsertSchema.safeParse({ ...base, coverImage: url }).success).toBe(false);
  });

  it.each(hostile)("rejects %s in screenshots", (url) => {
    expect(projectInsertSchema.safeParse({ ...base, screenshots: [url] }).success).toBe(false);
  });

  it("accepts http(s) URLs", () => {
    const r = projectInsertSchema.safeParse({
      ...base,
      coverImage: "https://cdn.example.com/cover.webp",
      screenshots: ["https://cdn.example.com/1.webp", "http://cdn.example.com/2.webp"],
    });
    expect(r.success).toBe(true);
  });

  it("treats a cleared upload field as null rather than failing", () => {
    const r = projectInsertSchema.safeParse({ ...base, coverImage: "" });
    expect(r.success).toBe(true);
    expect(r.success && r.data.coverImage).toBeNull();
  });

  it("caps screenshots at six", () => {
    const six = Array.from({ length: 6 }, (_, i) => `https://cdn.example.com/${i}.webp`);
    expect(projectInsertSchema.safeParse({ ...base, screenshots: six }).success).toBe(true);
    expect(
      projectInsertSchema.safeParse({
        ...base,
        screenshots: [...six, "https://cdn.example.com/7.webp"],
      }).success,
    ).toBe(false);
  });

  it("still rejects a repo value that is a URL rather than a slug", () => {
    const r = projectInsertSchema.safeParse({ ...base, repo: "https://github.com/x/y" });
    expect(r.success).toBe(false);
  });
});

describe("drawings", () => {
  const service = { title: "a", description: "b" };
  const funding = { label: "a", url: "https://x.test" };

  it("accepts a known kind, art and drawing, or nothing", () => {
    for (const kind of ["cli", "card", null, undefined])
      expect(projectInsertSchema.safeParse({ ...base, kind }).success).toBe(true);
    for (const art of ["get_time_ago", "LearnBook", null, undefined])
      expect(projectInsertSchema.safeParse({ ...base, art }).success).toBe(true);
    for (const drawing of ["devops", null, undefined])
      expect(serviceInsertSchema.safeParse({ ...service, drawing }).success).toBe(true);
    for (const drawing of ["mug", null, undefined])
      expect(fundingLinkInsertSchema.safeParse({ ...funding, drawing }).success).toBe(true);
  });

  it("refuses an unknown kind and drawing", () => {
    expect(projectInsertSchema.safeParse({ ...base, kind: "game" }).success).toBe(false);
    expect(serviceInsertSchema.safeParse({ ...service, drawing: "heart" }).success).toBe(false);
    expect(fundingLinkInsertSchema.safeParse({ ...funding, drawing: "web" }).success).toBe(false);
  });

  // The server reads public/art/<art>.svg with this value.
  it.each(["../../.env", "kinds/cli", "a\\b", "", ".."])(
    "refuses %j as the name of an art",
    (art) => expect(projectInsertSchema.safeParse({ ...base, art }).success).toBe(false),
  );
});

describe("taglineInsertSchema", () => {
  it("a tagline of 41 characters is refused", () => {
    expect(taglineInsertSchema.safeParse({ text: "a".repeat(40) }).success).toBe(true);
    const r = taglineInsertSchema.safeParse({ text: "a".repeat(41) });
    expect(r.error?.issues[0]?.message).toBe("Use up to 40 characters.");
  });
});
