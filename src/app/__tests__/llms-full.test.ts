import { describe, expect, it, vi } from "vitest";

// Every section reads the DB through the homepage loaders; mock them so the test needs no
// database and so the assertions pin that the output comes from that data, not from prose.
vi.mock("@/lib/queries", () => ({
  getProfile: async () => ({
    name: "Nikhil Rajput",
    bio: "Bio paragraph from the database.",
    roles: ["SDE-1", "Open Source Contributor"],
    avatarUrl: "",
    resumeUrl: "",
    heroTagline: null,
    sectionVisibility: { skills: false },
    stats: { years: 5, repos: 77, stars: 631, followers: 114 },
  }),
  getProjectsMerged: async () => [
    {
      repo: "flutter_carousel_widget",
      title: "Flutter Carousel Widget",
      description: "A customizable Flutter carousel widget.",
      stars: 47,
      tags: ["Carousel"],
      featured: true,
      htmlUrl: "https://github.com/nixrajput/flutter_carousel_widget",
    },
    {
      repo: "siphon",
      title: "Siphon",
      description: "Sync any database, anywhere.",
      stars: 1,
      tags: [],
      featured: false,
      htmlUrl: "https://github.com/nixrajput/siphon",
    },
    {
      repo: "pg-sync",
      title: "pg-sync",
      description: "No stars yet.",
      stars: 0,
      tags: [],
      featured: false,
      htmlUrl: "https://github.com/nixrajput/pg-sync",
    },
  ],
  getExperiences: async () => [
    {
      role: "Software Development Engineer",
      org: "StarApps Studio",
      period: "Jul 2024 - Present",
      location: "Pune, India",
      isCurrent: true,
      description: ["Leading AI integration."],
    },
  ],
  getSkills: async () => [{ name: "Should not render", category: "Hidden", iconPath: "" }],
  getFaqs: async () => [
    { id: 1, question: "Who is Nikhil Rajput?", answer: "An engineer.", order: 0 },
  ],
}));

import { GET } from "../llms-full.txt/route";

describe("llms-full.txt", () => {
  it("renders identity, bio, stats, projects and experience from the loaders", async () => {
    const text = await (await GET()).text();
    expect(text).toContain("# Nikhil Rajput - Full Profile");
    expect(text).toContain("SDE-1 · Open Source Contributor");
    expect(text).toContain("Software Development Engineer at StarApps Studio (Jul 2024 - Present)");
    expect(text).toContain("Bio paragraph from the database.");
    expect(text).toContain("**GitHub stars across owned repositories:** 631");
    expect(text).toContain(
      "**Flutter Carousel Widget** (featured) - A customizable Flutter carousel widget. (47 GitHub stars)",
    );
    expect(text).toContain(
      "- **Software Development Engineer** - StarApps Studio, Pune, India · Jul 2024 - Present",
    );
    expect(text).toContain("  - Leading AI integration.");
    expect(text).toContain("### Who is Nikhil Rajput?");
  });

  it("pluralises the star count on the number, not always", async () => {
    const text = await (await GET()).text();
    expect(text).toContain("(1 GitHub star)");
    expect(text).toContain("(47 GitHub stars)");
    expect(text).toContain("(0 GitHub stars)");
    expect(text).not.toContain("(1 GitHub stars)");
  });

  it("omits a hidden section entirely, heading included", async () => {
    const text = await (await GET()).text();
    expect(text).not.toContain("Should not render");
    // The heading is the part a status or substring check misses: an empty section still
    // renders "## Tech Stack" with nothing under it and reads as missing data.
    expect(text).not.toContain("## Tech Stack");
    expect(text).toContain("## Projects");
    expect(text).toContain("## Experience");
    expect(text).toContain("## FAQ");
  });

  it("carries no hand-typed figures or projects", async () => {
    const text = await (await GET()).text();
    for (const stale of ["1 000+", "100 000+", "nx-admin", "NixLab Blog", "five years"]) {
      expect(text).not.toContain(stale);
    }
  });
});

describe("llms-full.txt with every optional section hidden", () => {
  it("drops those headings and still renders the fixed sections", async () => {
    vi.resetModules();
    vi.doMock("@/lib/queries", () => ({
      getProfile: async () => ({
        name: "Nikhil Rajput",
        bio: "Bio paragraph from the database.",
        roles: ["SDE-1"],
        avatarUrl: "",
        resumeUrl: "",
        heroTagline: null,
        sectionVisibility: { skills: false, projects: false, experience: false, faq: false },
        stats: { years: 5, repos: 77, stars: 631, followers: 114 },
      }),
      getProjectsMerged: async () => [],
      getExperiences: async () => [],
      getSkills: async () => [],
      getFaqs: async () => [],
    }));
    const { GET: gated } = await import("../llms-full.txt/route");
    const text = await (await gated()).text();

    for (const heading of ["## Tech Stack", "## Projects", "## Experience", "## FAQ"]) {
      expect(text).not.toContain(heading);
    }
    expect(text).toContain("## By the numbers");
    expect(text).toContain("## Open-Source");
    expect(text).toContain("## Contact");
    // No heading may be left with a blank body, whichever sections are on.
    expect(text).not.toMatch(/^## .+\n\n(?=## )/m);
  });
});

describe("llms-full.txt with numbers that nobody has", () => {
  it("leaves them out and never prints null", async () => {
    vi.resetModules();
    vi.doMock("@/lib/queries", () => ({
      getProfile: async () => ({
        name: "Nikhil Rajput",
        bio: "Bio paragraph from the database.",
        roles: ["SDE-1"],
        sectionVisibility: {},
        stats: { years: 5, repos: null, stars: null, followers: null },
      }),
      getProjectsMerged: async () => [],
      getExperiences: async () => [],
      getSkills: async () => [],
      getFaqs: async () => [],
    }));
    const { GET: empty } = await import("../llms-full.txt/route");
    const text = await (await empty()).text();

    expect(text).toContain("**Years of professional experience:** 5");
    expect(text).not.toContain("GitHub followers");
    expect(text).not.toContain("null");
  });
});
