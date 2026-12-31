import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Logo } from "./Logo";

describe("Logo", () => {
  it("renders an svg with accessible name matching /nikhil rajput/i", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: /nikhil rajput/i })).toBeInTheDocument();
  });

  it("renders wordmark 'nixrajput' when withWordmark is true", () => {
    render(<Logo withWordmark />);
    expect(screen.getByText("nixrajput")).toBeInTheDocument();
  });

  it("does NOT render wordmark by default", () => {
    render(<Logo />);
    expect(screen.queryByText("nixrajput")).not.toBeInTheDocument();
  });
});

describe("two logos on one page", () => {
  // The bar has a second, hidden copy. A shared gradient id would point into the hidden one.
  it("each has gradient ids of its own", () => {
    const { container } = render(
      <>
        <Logo />
        <Logo />
      </>,
    );
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });
});
