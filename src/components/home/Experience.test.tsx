import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Experience } from "./Experience";
import type { ExperienceRow } from "@/lib/queries";

afterEach(cleanup);

const job = (id: number, more: Partial<ExperienceRow> = {}): ExperienceRow => ({
  id,
  role: `Role ${id}`,
  org: `Org ${id}`,
  period: "2020 - 2022",
  location: "Remote",
  isCurrent: false,
  description: [`Did thing ${id}`],
  order: id,
  ...more,
});

const roles = () => screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);

describe("Experience", () => {
  it("lists the jobs by order with period, place and description", () => {
    render(<Experience experiences={[job(2), job(1)]} />);
    expect(roles()).toEqual(["Role 1", "Role 2"]);
    expect(screen.getByText("Org 1")).toBeInTheDocument();
    expect(screen.getAllByText("2020 - 2022")).toHaveLength(2);
    expect(screen.getAllByText("Remote")).toHaveLength(2);
    expect(screen.getByText("Did thing 2")).toBeInTheDocument();
  });

  it("shows no empty list for a job without a description, and no empty place", () => {
    const { container } = render(
      <Experience experiences={[job(1, { description: [], location: null })]} />,
    );
    expect(container.querySelector(".job ul")).toBeNull();
    expect(container.querySelectorAll(".job .org span")).toHaveLength(1);
  });

  it("keeps its head and draws no rail without jobs", () => {
    const { container } = render(<Experience experiences={[]} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Where I've worked");
    expect(container.querySelector("ol")).toBeNull();
  });
});
