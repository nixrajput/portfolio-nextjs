import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Skills } from "./Skills";

afterEach(cleanup);

const skill = (name: string, category: string, order: number) => ({
  name,
  category,
  order,
  iconPath: "/skills/react.svg",
});

describe("Skills", () => {
  it("puts each category in its tray, in the order of the skills", () => {
    const { container } = render(
      <Skills
        skills={[skill("Node", "Back", 3), skill("React", "Front", 1), skill("CSS", "Front", 2)]}
      />,
    );
    const trays = [...container.querySelectorAll(".tray")].map((t) => [
      t.querySelector("h3")!.textContent,
      ...[...t.querySelectorAll("li")].map((li) => li.textContent),
    ]);
    expect(trays).toEqual([
      ["Front", "React", "CSS"],
      ["Back", "Node"],
    ]);
  });

  it("marks a full tray, which gets fewer columns on a phone", () => {
    const five = [1, 2, 3, 4, 5].map((n) => skill(`S${n}`, "Five", n));
    const { container } = render(<Skills skills={[...five, skill("Solo", "One", 6)]} />);
    const [full, single] = container.querySelectorAll(".tray");
    expect(full).toHaveClass("many");
    expect(single).not.toHaveClass("many");
  });

  it("keeps its head and draws no tray without skills", () => {
    const { container } = render(<Skills skills={[]} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Tools I work with");
    expect(container.querySelector(".bento")).toBeNull();
  });
});
