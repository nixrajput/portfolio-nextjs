import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getExperiences,
  getFaqs,
  getProfile,
  getProjectsMerged,
  getServices,
  getSkills,
  getSocialLinks,
  getTestimonials,
} from "@/lib/queries";
import { loadHome } from "./home-data";

vi.mock("@/lib/queries", () => ({
  getProfile: vi.fn(),
  getProjectsMerged: vi.fn(async () => []),
  getExperiences: vi.fn(async () => []),
  getSkills: vi.fn(async () => []),
  getServices: vi.fn(async () => []),
  getSocialLinks: vi.fn(),
  getFundingLinks: vi.fn(async () => []),
  getFaqs: vi.fn(async () => []),
  getTestimonials: vi.fn(async () => []),
  getRandomTagline: vi.fn(async () => null),
}));

function given(sectionVisibility: Record<string, boolean>, email?: string) {
  vi.mocked(getProfile).mockResolvedValue({
    name: "Ada Lovelace",
    bio: "Bio",
    roles: [],
    avatarUrl: "/a.png",
    resumeUrl: "",
    heroTagline: null,
    sectionVisibility,
    stats: { years: null, repos: null, stars: null, followers: null },
  });
  vi.mocked(getSocialLinks).mockResolvedValue(
    email ? [{ platform: "Email", url: email, username: "", order: 0 }] : [],
  );
}

beforeEach(() => vi.clearAllMocks());

describe("loadHome", () => {
  it("a hidden section asks the database for nothing", async () => {
    given({
      projects: false,
      experience: false,
      skills: false,
      services: false,
      testimonials: false,
      faq: false,
    });
    const data = await loadHome();
    for (const query of [
      getProjectsMerged,
      getExperiences,
      getSkills,
      getServices,
      getTestimonials,
      getFaqs,
    ]) {
      expect(query).not.toHaveBeenCalled();
    }
    expect(data.visible.faq).toBe(false);
  });

  it("the preview gets the hidden sections too, and still knows that they are hidden", async () => {
    given({ projects: false, faq: false });
    const data = await loadHome({ hidden: true });
    expect(getProjectsMerged).toHaveBeenCalledOnce();
    expect(getFaqs).toHaveBeenCalledOnce();
    expect(data.visible).toEqual({ projects: false, faq: false });
  });

  it('top picks carry the drawing, all others { type: "later" }', async () => {
    given({});
    const project = { repo: "siphon", title: "Siphon", tags: [], coverImage: null, art: "siphon" };
    vi.mocked(getProjectsMerged).mockResolvedValue([
      { ...project, id: 1, featured: true, artSvg: '<svg id="x"/>' },
      { ...project, id: 2, featured: false, artSvg: '<svg id="x"/>' },
    ] as unknown as Awaited<ReturnType<typeof getProjectsMerged>>);
    const [top, other] = (await loadHome()).projects;
    expect(top.picture).toEqual({ type: "svg", svg: '<svg id="p1-x"/>' });
    expect(other.picture).toEqual({ type: "later" });
    expect(top).not.toHaveProperty("artSvg");
    expect(other).not.toHaveProperty("artSvg");
  });

  it("gives the address of a mailto link, and none for a web address or without the link", async () => {
    const address = async (url?: string) => {
      given({}, url);
      return (await loadHome()).email;
    };
    expect(await address("mailto:a@example.test")).toBe("a@example.test");
    expect(await address("https://example.test/write")).toBe("");
    expect(await address()).toBe("");
  });
});
