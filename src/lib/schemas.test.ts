import { describe, it, expect } from "vitest";
import {
  fundingLinkInsertSchema,
  projectInsertSchema,
  reorderTaglinesSchema,
  serviceInsertSchema,
  skillInsertSchema,
  socialLinkInsertSchema,
  profileInsertSchema,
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
      coverImage: "https://nixrajput.com/cover.webp",
      screenshots: ["https://nixrajput.com/1.webp", "http://nixrajput.com/2.webp"],
    });
    expect(r.success).toBe(true);
  });

  it("treats a cleared upload field as null rather than failing", () => {
    const r = projectInsertSchema.safeParse({ ...base, coverImage: "" });
    expect(r.success).toBe(true);
    expect(r.success && r.data.coverImage).toBeNull();
  });

  it("caps screenshots at six", () => {
    const six = Array.from({ length: 6 }, (_, i) => `https://nixrajput.com/${i}.webp`);
    expect(projectInsertSchema.safeParse({ ...base, screenshots: six }).success).toBe(true);
    expect(
      projectInsertSchema.safeParse({
        ...base,
        screenshots: [...six, "https://nixrajput.com/7.webp"],
      }).success,
    ).toBe(false);
  });

  it("still rejects a repo value that is a URL rather than a slug", () => {
    const r = projectInsertSchema.safeParse({ ...base, repo: "https://github.com/x/y" });
    expect(r.success).toBe(false);
  });
});

describe("names and addresses", () => {
  it.each([".", ".."])("refuses %j as a repository", (repo) =>
    expect(projectInsertSchema.safeParse({ ...base, repo }).success).toBe(false),
  );
  it("accepts a repository with a dot", () => {
    for (const repo of [".github", "next.js", "..."])
      expect(projectInsertSchema.safeParse({ ...base, repo }).success).toBe(true);
  });

  it("takes an icon from this site or from a host that the site shows", () => {
    const accepts = (iconPath: string) =>
      skillInsertSchema.safeParse({ name: "a", category: "b", iconPath }).success;
    for (const good of ["/skills/react.svg", "https://a.public.blob.vercel-storage.com/a.svg"])
      expect(accepts(good), good).toBe(true);
    for (const bad of [
      "",
      "react.svg",
      "javascript:alert(1)",
      "data:image/png;base64,AA",
      "//evil.test/a.png",
      "/\\evil.test/a.png",
      "https://evil.test/a.png",
    ])
      expect(accepts(bad), bad).toBe(false);
  });

  it("refuses a cover and a screenshot that the site can't show", () => {
    const other = "https://evil.test/a.png";
    for (const wrong of [{ coverImage: other }, { screenshots: [other] }])
      expect(projectInsertSchema.safeParse({ ...base, ...wrong }).error?.issues[0]?.message).toBe(
        "Images from this address do not show on your site. Upload the file instead.",
      );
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

describe("profileInsertSchema", () => {
  const good = { name: "n".repeat(200), bio: "b".repeat(20_000), roles: ["r".repeat(200)] };

  it("takes texts up to the limits of the preview", () => {
    const most = { ...good, roles: Array(50).fill("r".repeat(200)), heroTagline: "l".repeat(200) };
    expect(profileInsertSchema.safeParse(most).success).toBe(true);
  });

  it.each([
    [{ name: "n".repeat(201) }, "Use up to 200 characters for your name."],
    [{ bio: "b".repeat(20_001) }, "Use up to 20000 characters for your bio."],
    [{ roles: ["r".repeat(201)] }, "Use up to 200 characters for each role."],
    [{ roles: Array(51).fill("r") }, "Use up to 50 roles."],
    [{ heroTagline: "l".repeat(201) }, "Use up to 200 characters for the line above your name."],
  ])("refuses more, case %#", (more, message) => {
    const r = profileInsertSchema.safeParse({ ...good, ...more });
    expect(r.error?.issues[0]?.message).toBe(message);
  });

  it("adds nothing for what a save leaves out, so nothing saved is emptied", () => {
    expect(Object.keys(profileInsertSchema.parse(good)).sort()).toEqual(["bio", "name", "roles"]);
  });
});

describe("taglineInsertSchema", () => {
  it("a tagline of 41 characters is refused", () => {
    expect(taglineInsertSchema.safeParse({ text: "a".repeat(40) }).success).toBe(true);
    const r = taglineInsertSchema.safeParse({ text: "a".repeat(41) });
    expect(r.error?.issues[0]?.message).toBe("Use up to 40 characters.");
  });

  it("refuses a tagline of only spaces and takes the outer spaces off", () => {
    expect(taglineInsertSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(taglineInsertSchema.parse({ text: " Ship it " }).text).toBe("Ship it");
  });
});

describe("reorderTaglinesSchema", () => {
  it("refuses one id in small and in capital letters", () => {
    const id = "abcdefab-1111-4111-8111-111111111111";
    expect(reorderTaglinesSchema.safeParse([id, id.toUpperCase()]).success).toBe(false);
    expect(reorderTaglinesSchema.parse([id.toUpperCase()])).toEqual([id]);
  });
});

describe("socialLinkInsertSchema", () => {
  const accepts = (url: string) => socialLinkInsertSchema.safeParse({ platform: "x", url }).success;

  it.each(["https://github.com/nixrajput", "http://x.test", "mailto:me@example.com"])(
    "accepts %s",
    (url) => expect(accepts(url)).toBe(true),
  );

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "tel:123",
    "me@example.com",
    "mailto:",
    "mailto:me",
    "mailto:me@example.com?bcc=you@example.com",
    "mailto:me@example.com,you@example.com",
    "mailto:me@example.com%0Abcc:you@example.com",
    "mailto:me@example.com\nbcc:you@example.com",
    "mailto:me@example.com ",
    "x\nmailto:me@example.com",
    "javascript:alert(1)//mailto:me@example.com",
  ])("refuses %j", (url) => expect(accepts(url)).toBe(false));

  it("says what to write", () => {
    const r = socialLinkInsertSchema.safeParse({ platform: "x", url: "me@example.com" });
    expect(r.error?.issues[0]?.message).toBe(
      "Enter a link like https://github.com/you or mailto:you@example.com.",
    );
  });
});
