import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { ServiceCard } from "./ServiceCard";
import type { ServiceRow } from "./Services";

const service = (over: Partial<ServiceRow> = {}): ServiceRow => ({
  id: 1,
  title: "API Design",
  description: "RESTful and GraphQL APIs, from the first schema to the last release.",
  shortDescription: "I design APIs.",
  icon: null,
  drawing: null,
  order: 0,
  ...over,
});

/** Where each element is on the screen. jsdom itself puts everything at 0 with no size. */
const place = (top: number) =>
  vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockReturnValue({ top, bottom: top + 300 } as DOMRect);

/** As on the site: the server's markup first, then the script. */
const arrive = (ui: React.ReactElement) => {
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(ui);
  return render(ui, { container, hydrate: true });
};

afterEach(() => {
  vi.restoreAllMocks();
  window.getSelection()?.removeAllRanges();
});

const parts = () => ({
  card: screen.getByRole("article"),
  button: screen.getByRole("button", { name: "More about API Design" }),
});

describe("ServiceCard drawing", () => {
  it("shows the first drawing for a service without one, or with an unknown one", () => {
    for (const drawing of [null, "gone"]) {
      const { container, unmount } = render(<ServiceCard service={service({ drawing })} />);
      expect(container.querySelector("svg.sv .sv-swipe")).toBeInTheDocument();
      unmount();
    }
  });

  it("shows the chosen drawing", () => {
    const { container } = render(<ServiceCard service={service({ drawing: "database" })} />);
    expect(container.querySelector("svg.sv .sv-level")).toBeInTheDocument();
    expect(container.querySelector("svg.sv .sv-swipe")).toBeNull();
  });
});

describe("ServiceCard", () => {
  it("opens as a whole, by mouse and by keyboard, and aria-expanded follows", async () => {
    place(2000);
    const user = userEvent.setup();
    render(<ServiceCard service={service()} />);
    const { card, button } = parts();
    const isOpen = (open: boolean) => {
      expect(button).toHaveAttribute("aria-expanded", String(open));
      expect(card.hasAttribute("data-folded")).toBe(!open);
    };
    isOpen(false);
    expect(button.getAttribute("aria-controls")).toBe(screen.getByText(/from the first/).id);

    await user.click(screen.getByRole("heading"));
    isOpen(true);
    await user.click(screen.getByText("I design APIs."));
    isOpen(false);
    await user.click(button);
    isOpen(true);
    await user.keyboard("{Escape}");
    isOpen(false);
    await user.keyboard("{Enter}");
    isOpen(true);
    await user.keyboard(" ");
    isOpen(false);
  });

  it("stays as it is when the click ends a selection of text, but not for its button", () => {
    place(2000);
    render(<ServiceCard service={service()} />);
    const { button } = parts();
    window.getSelection()!.selectAllChildren(screen.getByRole("heading"));
    fireEvent.click(screen.getByRole("heading"));
    expect(button).toHaveAttribute("aria-expanded", "false");
    // A key press leaves the selection as it is.
    fireEvent.click(button);
    expect(window.getSelection()!.toString()).not.toBe("");
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  // Chrome selects nothing when the drag starts left of the first line.
  it("stays open when the mouse was dragged, and closes on a shaky click or a tap", () => {
    place(2000);
    render(<ServiceCard service={service()} />);
    const { button } = parts();
    const text = screen.getByText(/from the first/);
    const press = (pointerType: string, moved: number) => {
      fireEvent.pointerDown(text, { pointerType, clientX: 10, clientY: 10 });
      fireEvent.click(text, { detail: 1, clientX: 10 + moved, clientY: 10 });
    };
    fireEvent.click(button);
    press("mouse", 40);
    expect(button).toHaveAttribute("aria-expanded", "true");
    press("mouse", 3);
    expect(button).toHaveAttribute("aria-expanded", "false");
    press("touch", 12);
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  /** A mouse click at one spot that leaves these letters of the full text selected. */
  const clickSelecting = (letters: number, more?: MouseEventInit) => {
    const text = screen.getByText(/from the first/);
    fireEvent.pointerDown(text, { pointerType: "mouse", clientX: 10, clientY: 10 });
    const range = document.createRange();
    range.setStart(text.firstChild!, 0);
    range.setEnd(text.firstChild!, letters);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    fireEvent.click(text, { detail: 1, clientX: 13, clientY: 10, ...more });
  };

  it("takes a shaky click as a click, and clears the letter that it selected", () => {
    place(2000);
    render(<ServiceCard service={service()} />);
    clickSelecting(1);
    expect(parts().button).toHaveAttribute("aria-expanded", "true");
    expect(String(window.getSelection())).toBe("");
    // Only one letter is a stray one.
    clickSelecting(2);
    expect(parts().button).toHaveAttribute("aria-expanded", "false");
    expect(String(window.getSelection())).toBe("RE");
  });

  it("turns once for a double click, and keeps its word selected", () => {
    place(2000);
    render(<ServiceCard service={service()} />);
    clickSelecting(0);
    clickSelecting(7, { detail: 2 });
    expect(parts().button).toHaveAttribute("aria-expanded", "true");
    expect(String(window.getSelection())).toBe("RESTful");
  });

  it("stays as it is when Shift and a click stretch a selection", () => {
    place(2000);
    render(<ServiceCard service={service()} />);
    clickSelecting(7, { shiftKey: true });
    expect(parts().button).toHaveAttribute("aria-expanded", "false");
    expect(String(window.getSelection())).toBe("RESTful");
  });

  it("keeps the Escape that closes it to itself", async () => {
    place(2000);
    const user = userEvent.setup();
    const above = vi.fn();
    render(
      <div onKeyDown={(e) => above(e.key)}>
        <ServiceCard service={service()} />
      </div>,
    );
    const { button } = parts();
    await user.click(button);
    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(above).not.toHaveBeenCalled();
    // A closed card has nothing to close.
    await user.keyboard("{Escape}");
    expect(above).toHaveBeenCalledWith("Escape");
  });

  it("has its button before the full text, so that a screen reader meets them in this order", () => {
    render(<ServiceCard service={service()} />);
    const after = parts().button.compareDocumentPosition(screen.getByText(/from the first/));
    expect(after & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("folds only when it is not on the screen as the script arrives", () => {
    for (const [top, open] of [
      [100, "true"],
      [-200, "true"],
      [2000, "false"],
      [-900, "false"],
    ] as const) {
      place(top);
      const { unmount, container } = arrive(<ServiceCard service={service()} />);
      expect(parts().button, `top ${top}`).toHaveAttribute("aria-expanded", open);
      expect(parts().card).toHaveAttribute("data-ready");
      unmount();
      container.remove();
    }
  });

  // On the admin panel, or on the way back from another page: nobody has seen it open.
  it("starts folded when the browser makes it, on the screen too", () => {
    place(100);
    render(<ServiceCard service={service()} />);
    expect(parts().button).toHaveAttribute("aria-expanded", "false");
    expect(parts().card).toHaveAttribute("data-ready");
  });

  it("is open and not yet ready in the server's markup", () => {
    const html = renderToString(<ServiceCard service={service()} />);
    expect(html).toContain("from the first schema");
    expect(html).not.toContain("data-folded");
    expect(html).not.toContain("data-ready");
  });

  it.each([null, "", "  "])("has no button when the short text is %j", (shortDescription) => {
    render(<ServiceCard service={service({ shortDescription })} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/from the first schema/)).toBeInTheDocument();
  });

  it("has no button when both texts are the same", () => {
    render(<ServiceCard service={service({ shortDescription: service().description })} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getAllByText(/from the first schema/)).toHaveLength(1);
  });
});
