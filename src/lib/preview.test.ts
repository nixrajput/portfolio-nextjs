import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { HomeData } from "@/lib/home-data";
import { mergeDraft, previewDraftSchema, type PreviewDraft } from "./preview";

const saved = {
  visible: { faq: false, skills: true },
  tagline: "Saved line",
  profile: {
    name: "Ada Lovelace",
    bio: "Saved bio",
    roles: ["Engineer"],
    avatarUrl: "/images/nikhil.png",
    heroTagline: "Saved chip",
    stats: { years: 5, repos: 1, stars: 2, followers: 3 },
  },
  socials: [{ platform: "Email", url: "mailto:a@example.test", username: "a", order: 0 }],
  email: "a@example.test",
  skills: [{ id: 1 }],
} as unknown as HomeData;

const profile = {
  name: "Grace Hopper",
  heroTagline: "",
  roles: ["Admiral"],
  bio: "New bio",
  avatarUrl: null,
};

const ok = (draft: unknown) => previewDraftSchema.safeParse(draft).success;

describe("mergeDraft", () => {
  it("an empty draft shows what is saved", () => {
    expect(mergeDraft(saved, {})).toEqual(saved);
  });

  it("switches sections and leaves the others as they are saved", () => {
    const { visible } = mergeDraft(saved, { visible: { faq: true } });
    expect(visible).toEqual({ faq: true, skills: true });
    expect(saved.visible.faq).toBe(false);
  });

  it("an empty tagline means that there is none", () => {
    expect(mergeDraft(saved, { tagline: "New" }).tagline).toBe("New");
    expect(mergeDraft(saved, { tagline: " " }).tagline).toBeNull();
  });

  it("the social links keep their order, and the email button follows them", () => {
    const url = "https://github.com/nixrajput";
    const next = mergeDraft(saved, {
      socials: [
        { platform: "github", url },
        { platform: "email", url: "mailto:b@example.test" },
      ],
    });
    expect(next.socials.map((s) => [s.platform, s.order])).toEqual([
      ["github", 0],
      ["email", 1],
    ]);
    expect(next.email).toBe("b@example.test");
    expect(mergeDraft(saved, { socials: [] }).email).toBe("");
  });

  it("the profile keeps the saved numbers, and no portrait means the one of the site", () => {
    const next = mergeDraft(saved, { profile }).profile;
    expect(next).toEqual({
      ...profile,
      avatarUrl: "/images/nikhil.png",
      stats: saved.profile.stats,
    });
  });
});

describe("previewDraftSchema", () => {
  it("takes a full draft, also with fields that are empty while the owner types", () => {
    const draft: PreviewDraft = {
      visible: { faq: true },
      tagline: "",
      socials: [{ platform: "x", url: "https://x.com/nixrajput07" }],
      profile: { ...profile, name: "", bio: "", roles: [] },
      look: { dark: true, palette: "ember" },
      at: "drop",
    };
    expect(previewDraftSchema.parse(draft)).toEqual(draft);
  });

  it("takes each portrait that the site can show, and no other", () => {
    const face = (avatarUrl: unknown) => ok({ profile: { ...profile, avatarUrl } });
    expect(face("/images/nikhil.png")).toBe(true);
    expect(face("https://x.public.blob.vercel-storage.com/a.webp")).toBe(true);
    for (const bad of [
      "//evil.test/a.png",
      "/\\evil.test/a.png",
      "http://nixrajput.com/a.png",
      "https://evil.test/a.png",
      "javascript:alert(1)",
      "data:image/svg+xml,<svg/>",
      "",
    ])
      expect(face(bad), bad).toBe(false);
  });

  it("refuses what has another shape", () => {
    for (const bad of [
      null,
      undefined,
      "preview-ready",
      7,
      [],
      { other: 1 },
      { tagline: 5 },
      { visible: { faq: "no" } },
      { visible: Object.fromEntries(Array.from({ length: 99 }, (_, i) => [`s${i}`, true])) },
      { at: "nowhere" },
      { look: { dark: true, palette: "neon" } },
      { look: { dark: true, palette: "constructor" } },
      { profile: { name: "Only a name" } },
      { tagline: "x".repeat(5000) },
      { profile: { ...profile, bio: "x".repeat(100_000) } },
      { profile: { ...profile, roles: Array(1000).fill("a") } },
      { socials: Array(1000).fill({ platform: "x", url: "https://x.com" }) },
    ])
      expect(ok(bad), JSON.stringify(bad)?.slice(0, 80)).toBe(false);
  });

  it("refuses an address that could run a script", () => {
    for (const url of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:x",
      "//evil.test",
    ])
      expect(ok({ socials: [{ platform: "x", url }] }), url).toBe(false);
  });

  it("a message with __proto__ changes no prototype", () => {
    for (const text of [
      '{"__proto__":{"polluted":1}}',
      '{"visible":{"__proto__":true,"constructor":false}}',
      '{"visible":{"faq":true},"__proto__":{"tagline":"no"}}',
    ]) {
      const read = previewDraftSchema.safeParse(JSON.parse(text));
      if (read.success) {
        const merged = mergeDraft(saved, read.data);
        expect(Object.getPrototypeOf(merged.visible)).toBe(Object.prototype);
        expect(merged.tagline).toBe("Saved line");
      }
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    }
  });
});

it("nothing in src knows the sign-in of the browser tests", () => {
  const src = join(process.cwd(), "src");
  const files = readdirSync(src, { recursive: true, encoding: "utf-8" }).filter((name) =>
    /\.(ts|tsx|css)$/.test(name),
  );
  expect(files.length).toBeGreaterThan(100);
  const word = ["admin", "session"].join("-");
  for (const name of files)
    expect(readFileSync(join(src, name), "utf-8"), name).not.toMatch(
      new RegExp(`${word}|from ["'][^"']*e2e/`),
    );
});
