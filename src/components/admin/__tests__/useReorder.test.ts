import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement as h } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Hand } from "../kit/Hand";
import { PageNote } from "../kit/Note";
import { Toasts } from "../kit/Toasts";
import { useReorder } from "../useReorder";
import type { ActionResult } from "@/lib/admin-error";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/skills",
}));

afterEach(cleanup);

type Skill = { id: number; name: string; order: number };
const SKILLS: Skill[] = [
  { id: 1, name: "Dart", order: 2 },
  { id: 2, name: "Go", order: 5 },
  { id: 3, name: "Rust", order: 9 },
];

function List({ rows, save }: { rows: Skill[]; save: (r: Skill[]) => Promise<ActionResult> }) {
  const order = useReorder(rows, save);
  return h(
    "div",
    null,
    h(PageNote),
    h(
      "ul",
      null,
      order.rows.map((r) =>
        h("li", { key: r.id, ...order.itemProps(r.id) }, h(Hand, { order, id: r.id }), r.name),
      ),
    ),
    h(Toasts),
  );
}

const names = () => screen.getAllByRole("listitem").map((li) => li.textContent);
const said = () => document.getElementById("say")!.textContent;
const grip = (label: string) => screen.getByRole("button", { name: label });
const press = (keys: string) => userEvent.keyboard(keys);
const ok = () => vi.fn<(r: Skill[]) => Promise<ActionResult>>().mockResolvedValue({ ok: true });

describe("useReorder", () => {
  it("Enter lifts a card, the arrow keys move it, Enter puts it down, Escape puts it back", async () => {
    const save = ok();
    render(h(List, { rows: SKILLS, save }));
    act(() => grip("Move Dart").focus());
    await press("{Enter}");
    expect(said()).toContain("Dart picked up. Place 1 of 3.");
    await press("{ArrowDown}{ArrowRight}");
    expect(names()).toEqual(["Go", "Rust", "Dart"]);
    expect(said()).toBe("Place 3 of 3.");
    expect(grip("Put Dart here")).toHaveFocus();
    expect(save).not.toHaveBeenCalled();
    await press("{Escape}");
    expect(names()).toEqual(["Dart", "Go", "Rust"]);
    expect(said()).toBe("Back to its old place.");

    await press("{Enter}{ArrowDown}{Enter}");
    expect(names()).toEqual(["Go", "Dart", "Rust"]);
    expect(said()).toBe("Dart is on place 2.");
    expect(save).toHaveBeenCalledOnce();
  });

  it("only the order numbers of the shown group change places", async () => {
    const save = ok();
    render(h(List, { rows: SKILLS, save }));
    act(() => grip("Move Rust").focus());
    await press("{Enter}{ArrowUp}{ArrowUp}{Enter}");
    expect(save.mock.calls[0]![0].map((r) => [r.name, r.order])).toEqual([
      ["Rust", 2],
      ["Dart", 5],
      ["Go", 9],
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(save.mock.calls[1]![0].map((r) => [r.name, r.order])).toEqual([
      ["Dart", 2],
      ["Go", 5],
      ["Rust", 9],
    ]);
    expect(names()).toEqual(["Dart", "Go", "Rust"]);
  });

  it("rows with the same number get numbers that hold the new order", async () => {
    const save = ok();
    render(h(List, { rows: SKILLS.map((r) => ({ ...r, order: 0 })), save }));
    await userEvent.click(grip("Move Dart"));
    await userEvent.click(screen.getByRole("button", { name: "Move Dart back" }));
    await userEvent.click(grip("Put Dart here"));
    expect(save.mock.calls[0]![0].map((r) => [r.name, r.order])).toEqual([
      ["Go", 0],
      ["Dart", 1],
      ["Rust", 2],
    ]);
  });

  it("the grip drags a card, saves once, and the click after it does not lift", async () => {
    const save = ok();
    render(h(List, { rows: SKILLS, save }));
    // jsdom has no layout: three rows of 40 px.
    screen.getAllByRole("listitem").forEach((li, i) => {
      li.getBoundingClientRect = () => new DOMRect(0, 200 + i * 40, 200, 40);
    });
    const handle = grip("Move Dart");
    handle.setPointerCapture = vi.fn();
    const at = (clientY: number) => ({ clientX: 10, clientY, pointerId: 1, button: 0 });
    fireEvent.pointerDown(handle, at(220));
    fireEvent.pointerMove(handle, at(304));
    expect(handle.closest("li")).toHaveAttribute("data-lifted", "true");
    expect(save).not.toHaveBeenCalled();
    fireEvent.pointerUp(handle, at(304));
    fireEvent.click(handle);
    await screen.findByText("Order saved");
    expect(names()).toEqual(["Go", "Rust", "Dart"]);
    expect(save).toHaveBeenCalledOnce();
    expect(grip("Move Dart")).toHaveAttribute("aria-pressed", "false");
  });

  it("a refused order goes back", async () => {
    render(
      h(List, {
        rows: SKILLS,
        save: async () => ({ ok: false, kind: "server", message: "x" }) as const,
      }),
    );
    act(() => grip("Move Dart").focus());
    await press("{Enter}{ArrowDown}{Enter}");
    expect(names()).toEqual(["Dart", "Go", "Rust"]);
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't save the order");
  });

  it("numbers from the server win over the order on the screen", () => {
    const view = render(h(List, { rows: SKILLS, save: ok() }));
    view.rerender(
      h(List, { rows: [{ ...SKILLS[0]!, order: 10 }, ...SKILLS.slice(1)], save: ok() }),
    );
    expect(names()).toEqual(["Go", "Rust", "Dart"]);
  });
});
