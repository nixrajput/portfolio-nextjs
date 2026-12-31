import { beforeEach, describe, expect, it } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { render, screen } from "@testing-library/react";
import { Services, type ServiceRow } from "./Services";

const row = (id: number, title: string, order: number): ServiceRow => ({
  id,
  title,
  description: `${title} in full.`,
  shortDescription: `${title} in short.`,
  icon: "code",
  drawing: "web",
  order,
});

// The motion of the section asks for the setting of the system.
beforeEach(() => installMatchMedia());

describe("Services", () => {
  it("shows the cards in their order, each with its own wait and ids", () => {
    const { container } = render(<Services services={[row(1, "Second", 2), row(2, "First", 1)]} />);
    expect(container.querySelector("section#services")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("What I do");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "First",
      "Second",
    ]);
    const cards = screen.getAllByRole("article");
    expect(cards.map((c) => c.style.getPropertyValue("--k"))).toEqual(["0", "1"]);
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("says so when there is none", () => {
    const { container } = render(<Services services={[]} />);
    expect(screen.getByText("No services listed yet.")).toBeInTheDocument();
    expect(container.querySelector(".svc-grid")).toBeNull();
  });
});
