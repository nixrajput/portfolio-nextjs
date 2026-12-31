import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Footer } from "./Footer";
import type { SocialRow } from "@/components/home/Contact";

const socials: SocialRow[] = [
  { platform: "x", url: "https://x.com/nix", username: "nix", order: 2 },
  { platform: "GitHub", url: "https://github.com/nix", username: "nix", order: 1 },
];

describe("Footer", () => {
  it("has the logo as the way back to the top", () => {
    render(<Footer socials={socials} />);
    const top = screen.getByRole("link", { name: "Back to top" });
    expect(top).toHaveAttribute("href", "#hero");
    // The bar makes this one hop.
    expect(top).toHaveClass("logo");
  });

  it("names each social link by its platform, in order", () => {
    render(<Footer socials={socials} />);
    expect(
      within(screen.getByRole("contentinfo"))
        .getAllByRole("link")
        .slice(1)
        .map((a) => a.getAttribute("aria-label")),
    ).toEqual(["GitHub", "X"]);
  });

  it("signs off with the year of today", () => {
    render(<Footer socials={[]} />);
    expect(screen.getByText(/Designed & built in India/)).toBeInTheDocument();
    expect(
      screen.getByText(`© ${new Date().getFullYear()} Nikhil Rajput. All rights reserved.`),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("contentinfo")).getAllByRole("link")).toHaveLength(1);
  });
});
