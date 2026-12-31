import { Children, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFaqs, getProfile, getSocialLinks } from "@/lib/queries";
import Home from "./page";

vi.mock("next/font/local", () => ({ default: () => ({ className: "" }) }));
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

/** What the page hands to its sections. It renders none of them. */
async function handed(sectionVisibility: Record<string, boolean>, links: string[] = []) {
  vi.mocked(getProfile).mockResolvedValue({
    sectionVisibility,
    roles: [],
    stats: [],
  } as unknown as Awaited<ReturnType<typeof getProfile>>);
  vi.mocked(getSocialLinks).mockResolvedValue(
    links.map((url) => ({ platform: "Email", url })) as Awaited<ReturnType<typeof getSocialLinks>>,
  );
  const page = (await Home()) as ReactElement<{ children: React.ReactNode }>;
  return Children.toArray(page.props.children).map(
    (part) => (part as ReactElement<Record<string, unknown>>).props,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("Home", () => {
  it("runs no query and shows no section for a FAQ that is switched off", async () => {
    const parts = await handed({ faq: false });
    expect(getFaqs).not.toHaveBeenCalled();
    expect(parts.some((props) => "faqs" in props)).toBe(false);
  });

  it("hands the questions to the FAQ that is switched on", async () => {
    const parts = await handed({});
    expect(getFaqs).toHaveBeenCalledOnce();
    expect(parts.some((props) => "faqs" in props)).toBe(true);
  });

  it("hands Contact the address of the Email link, and none without that link", async () => {
    const address = async (links: string[]) =>
      (await handed({}, links)).find((props) => "email" in props)!.email;
    expect(await address(["mailto:a@example.test"])).toBe("a@example.test");
    expect(await address([])).toBe("");
  });
});
