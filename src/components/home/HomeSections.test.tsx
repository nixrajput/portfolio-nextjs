import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { HomeData } from "@/lib/home-data";
import { HomeSections } from "./HomeSections";

// Every section is in the markup at once, as on the server.
const chunks = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("next/dynamic", () => ({
  default: (load: () => Promise<unknown>) => {
    let Loaded: ComponentType<object>;
    chunks.push(
      load().then((m) => {
        Loaded = (m as { default?: typeof Loaded }).default ?? (m as typeof Loaded);
      }),
    );
    return (props: object) => <Loaded {...props} />;
  },
}));
vi.mock("next-themes", () => ({ useTheme: () => ({}) }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "" }) }));

const IDS = [
  "about",
  "skills",
  "experience",
  "projects",
  "services",
  "testimonials",
  "support",
  "faq",
  "contact",
];

const data = (visible: Record<string, boolean>, more: Partial<HomeData> = {}) =>
  ({
    visible,
    tagline: "Ideate, build, and ship",
    profile: {
      name: "Ada Lovelace",
      bio: "Bio",
      roles: [],
      avatarUrl: "/a.png",
      heroTagline: null,
      stats: { years: null, repos: null, stars: null, followers: null },
    },
    projects: [{ repoName: "a", title: "A", description: "", tags: [], picture: { type: "none" } }],
    experiences: [
      { id: 1, role: "R", org: "O", period: "2020", description: [], isCurrent: false, order: 0 },
    ],
    skills: [{ name: "Go", iconPath: "/go.svg", category: "Languages", order: 0 }],
    services: [{ id: 1, title: "S", shortDescription: "s", description: "d", order: 0 }],
    testimonials: [],
    funding: [{ platform: "github", label: "Sponsor", url: "https://x.test", order: 0 }],
    faqs: [{ id: 1, question: "Q?", answer: "A.", order: 0 }],
    socials: [],
    email: "",
    ...more,
  }) as unknown as HomeData;

/** What the page holds: its sections, their numbers, the menu and the button of the hero. */
async function page(of: HomeData) {
  await Promise.all(chunks);
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(<HomeSections data={of} />);
  return {
    sections: [...box.querySelectorAll("section[id]")]
      .map((el) => el.id)
      .filter((id) => IDS.includes(id)),
    heads: [...box.querySelectorAll("section[id] .label b")].map(
      (b) => `#${b.closest("section[id]")!.id} ${b.textContent}`,
    ),
    menu: [...box.querySelectorAll('[data-testid="menu-section-link"]')]
      .map((a) => `${a.getAttribute("href")} ${a.querySelector("b")!.textContent}`)
      .filter((entry) => !entry.startsWith("#hero")),
    work: !!box.querySelector('a[href="#projects"].btn'),
  };
}

/** The menu and the headings of these sections: from 02, without a gap. Support has no number. */
const numbered = (ids: string[]) =>
  ids
    .filter((id) => id !== "support")
    .map((id, i) => `#${id} ${String(i + 2).padStart(2, "0")}`);

describe("HomeSections", () => {
  it("leaves out a hidden section, with its menu link and its number", async () => {
    for (let mask = 0; mask < 1 << IDS.length; mask++) {
      const visible = Object.fromEntries(IDS.map((id, i) => [id, !(mask & (1 << i))]));
      const shown = IDS.filter((id) => visible[id]);
      const got = await page(data(visible));
      expect(got, JSON.stringify(visible)).toEqual({
        sections: shown,
        heads: numbered(shown),
        menu: numbered(shown),
        work: visible.projects,
      });
    }
  }, 60_000);

  it("leaves out a section without content in the same way", async () => {
    const got = await page(
      data({}, { skills: [], experiences: [], projects: [], services: [], faqs: [], funding: [] }),
    );
    // Testimonials without a voice still holds the button that opens the form.
    const shown = ["about", "testimonials", "contact"];
    expect(got).toEqual({
      sections: shown,
      heads: numbered(shown),
      menu: numbered(shown),
      work: false,
    });
  });
});
