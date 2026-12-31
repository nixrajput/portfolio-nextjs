import { render, screen, cleanup } from "@testing-library/react";
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { Hero } from "./Hero";

beforeEach(() => installMatchMedia());
afterEach(cleanup);

const profile = {
  name: "Nikhil Rajput",
  roles: ["Full Stack Developer", "Flutter Developer"],
  line: null,
  work: true,
};

describe("Hero", () => {
  it("renders the name as the h1, split across two display lines", () => {
    render(<Hero {...profile} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent("Nikhil Rajput");
    expect([...h1.children].map((line) => line.textContent)).toEqual(["Nikhil", "Rajput"]);
    expect(h1).not.toHaveAttribute("style");
  });

  it("makes a long name smaller, so that it fits", () => {
    render(<Hero {...profile} name="Bartholomew Rajput" />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveClass("long");
    expect(heading.style.getPropertyValue("--long")).toBe("11");
  });

  it("renders the chip only with a line", () => {
    const { rerender } = render(<Hero {...profile} line="Building AI-native products" />);
    expect(screen.getByText("Building AI-native products")).toBeInTheDocument();
    rerender(<Hero {...profile} />);
    expect(screen.queryByText("Building AI-native products")).not.toBeInTheDocument();
  });

  it("lets the roles be read once: the copies of the loop are hidden", () => {
    render(<Hero {...profile} />);
    const copies = screen.getByTestId("hero-marquee").firstElementChild!.children;
    expect(copies).toHaveLength(4);
    expect([...copies].map((c) => c.getAttribute("aria-hidden"))).toEqual([
      null,
      "true",
      "true",
      "true",
    ]);
    for (const copy of copies) expect(copy).toHaveTextContent("Full Stack Developer");
  });

  it("renders View work and Sponsor, each only when it has a target", () => {
    const { rerender } = render(<Hero {...profile} />);
    expect(screen.getByRole("link", { name: /view work/i })).toHaveAttribute("href", "#projects");
    expect(screen.queryByRole("link", { name: /sponsor/i })).not.toBeInTheDocument();
    rerender(<Hero {...profile} sponsorUrl="https://github.com/sponsors/nixrajput" />);
    expect(screen.getByRole("link", { name: /sponsor/i })).toBeInTheDocument();
    rerender(<Hero {...profile} work={false} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("leaves no empty strip without roles or buttons", () => {
    const { container } = render(<Hero {...profile} roles={[]} work={false} />);
    expect(screen.queryByTestId("hero-marquee")).not.toBeInTheDocument();
    expect(container.querySelector(".cta")).toBeNull();
  });

  it("renders no avatar image and no scroll chevron", () => {
    render(<Hero {...profile} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/scroll/i)).not.toBeInTheDocument();
  });
});
