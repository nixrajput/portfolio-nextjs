import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Support } from "./Support";
import type { FundingRow } from "@/lib/queries";

const link = (label: string, order: number, over: Partial<FundingRow> = {}): FundingRow => ({
  label,
  url: `https://example.test/${order}`,
  primary: false,
  drawing: null,
  order,
  ...over,
});
const names = () => screen.getAllByRole("link").map((a) => a.textContent);

describe("Support", () => {
  it("is not there without a funding link", () => {
    const { container } = render(<Support funding={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("puts the primary link first, then the others in their order", () => {
    render(
      <Support
        funding={[link("Coffee", 3), link("Ko-fi", 2), link("Sponsors", 4, { primary: true })]}
      />,
    );
    expect(names()).toEqual(["Sponsors", "Ko-fi", "Coffee"]);
  });

  it("takes the first by order when none is primary", () => {
    render(<Support funding={[link("Coffee", 2), link("Ko-fi", 1)]} />);
    expect(names()).toEqual(["Ko-fi", "Coffee"]);
  });

  it("opens each link in a new tab, with an arrow on all but the primary", () => {
    render(<Support funding={[link("Sponsors", 1, { primary: true }), link("Ko-fi", 2)]} />);
    const [first, second] = screen.getAllByRole("link");
    for (const a of [first, second]) {
      expect(a).toHaveAttribute("target", "_blank");
      expect(a).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(first.querySelector("svg.i")).toBeNull();
    expect(second.querySelector("svg.i")).toHaveAttribute("aria-hidden", "true");
    expect(second).toHaveAccessibleName("Ko-fi");
  });

  it("draws the chosen vessel, and the heart for none or an unknown one", () => {
    render(
      <Support
        funding={[
          link("A", 1),
          link("B", 2, { drawing: "mug" }),
          link("C", 3, { drawing: "gone" }),
        ]}
      />,
    );
    const outlines = screen
      .getAllByRole("link")
      .map((a) => a.querySelector("svg.cupful .inside")!.getAttribute("d"));
    expect(outlines[0]).toMatch(/^M44 72/);
    expect(outlines[1]).toMatch(/^M20 22/);
    expect(outlines[2]).toBe(outlines[0]);
  });
});
