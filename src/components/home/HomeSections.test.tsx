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

const data = (visible: Record<string, boolean>) =>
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
    experiences: [],
    skills: [],
    services: [],
    testimonials: [],
    funding: [],
    faqs: [{ id: 1, question: "Q?", answer: "A.", order: 0 }],
    socials: [],
    email: "",
  }) as unknown as HomeData;

describe("HomeSections", () => {
  it("gives each heading the number of the menu, whatever is hidden", async () => {
    await Promise.all(chunks);
    const box = document.createElement("div");
    for (let mask = 0; mask < 1 << IDS.length; mask++) {
      const visible = Object.fromEntries(IDS.map((id, i) => [id, !(mask & (1 << i))]));
      box.innerHTML = renderToStaticMarkup(<HomeSections data={data(visible)} />);
      const menu = [...box.querySelectorAll('[data-testid="menu-section-link"]')]
        .map((a) => `${a.getAttribute("href")} ${a.querySelector("b")!.textContent}`)
        .filter((entry) => !entry.startsWith("#hero"));
      const heads = [...box.querySelectorAll("section[id] .label b")].map(
        (b) => `#${b.closest("section[id]")!.id} ${b.textContent}`,
      );
      expect(heads, JSON.stringify(visible)).toEqual(menu);
    }
  }, 60_000);
});
