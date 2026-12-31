import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { Bar } from "./Bar";

const socials = [
  { platform: "x", url: "https://x.com/nixrajput", username: "nixrajput", order: 2 },
  { platform: "GitHub", url: "https://github.com/nixrajput", username: "nixrajput", order: 1 },
];

const show = (hidden: string[] = []) =>
  render(
    <ThemeProvider attribute="class" enableSystem>
      <Bar tagline="Ideate, build, and ship" socials={socials} hidden={hidden} />
    </ThemeProvider>,
  );

const button = (name: string) => screen.getByRole("button", { name });
const looks = () => screen.getByRole("group", { name: "Appearance settings" });
const menu = () => document.querySelector("[aria-label=Navigation]")!;

beforeEach(() => {
  installMatchMedia();
  localStorage.clear();
  document.documentElement.className = "";
  delete document.documentElement.dataset.palette;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  window.scrollY = 0;
  // jsdom has none.
  Element.prototype.scrollIntoView = () => {};
  history.replaceState(null, "", "/");
});
afterEach(cleanup);

describe("Bar", () => {
  it("shows the active tagline in the bar and in the menu", () => {
    show();
    expect(screen.getAllByText("Ideate, build, and ship").length).toBeGreaterThan(1);
  });

  it("the menu closes with Escape and gives the focus back to its button", () => {
    show();
    const open = button("Open menu");
    fireEvent.click(open);
    expect(open).toHaveAttribute("aria-expanded", "true");
    expect(open).toHaveAccessibleName("Close menu");
    expect(menu()).toHaveAttribute("data-shown");
    expect(menu().contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(open).toHaveAttribute("aria-expanded", "false");
    expect(menu()).not.toHaveAttribute("data-shown");
    expect(document.activeElement).toBe(open);
  });

  it("a hidden section has no link in the menu", () => {
    show(["about", "faq"]);
    const links = screen.getAllByTestId("menu-section-link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "#hero",
      "#skills",
      "#experience",
      "#projects",
      "#services",
      "#testimonials",
      "#contact",
    ]);
    // The numbers follow the visible sections.
    expect(links.map((a) => a.querySelector("b")!.textContent)).toEqual([
      "01",
      "02",
      "03",
      "04",
      "05",
      "06",
      "07",
    ]);
  });

  it("opens the links of the menu in a new tab, but never the email link", () => {
    render(
      <ThemeProvider attribute="class" enableSystem>
        <Bar
          tagline={null}
          socials={[
            ...socials,
            { platform: "Email", url: "https://example.test/write", username: "", order: 3 },
          ]}
          hidden={[]}
        />
      </ThemeProvider>,
    );
    const link = (name: string) => menu().querySelector(`a.link[href*="${name}"]`)!;
    expect(link("github.com")).toHaveAttribute("target", "_blank");
    expect(link("example.test")).not.toHaveAttribute("target");
  });

  it("has a skip link to the first section that shows", () => {
    show(["about"]);
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute(
      "href",
      "#skills",
    );
  });

  it("leaves a click with Cmd or Ctrl to the browser", () => {
    show();
    document.body.append(Object.assign(document.createElement("section"), { id: "about" }));
    const open = button("Open menu");
    fireEvent.click(open);
    const link = screen.getAllByTestId("menu-section-link")[1];
    const push = vi.spyOn(history, "pushState");
    // True: nothing called preventDefault.
    expect(fireEvent.click(link, { metaKey: true })).toBe(true);
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(push).not.toHaveBeenCalled();
    expect(open).toHaveAttribute("aria-expanded", "true");
    push.mockRestore();
    document.getElementById("about")!.remove();
  });

  it("closes the menu also when the section of the link is not on the page", () => {
    show();
    const open = button("Open menu");
    fireEvent.click(open);
    fireEvent.click(screen.getAllByTestId("menu-section-link")[1]);
    expect(open).toHaveAttribute("aria-expanded", "false");
  });

  it("adds one history entry for many clicks on the same link", () => {
    show();
    document.body.append(Object.assign(document.createElement("section"), { id: "hero" }));
    const push = vi.spyOn(history, "pushState");
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    expect(push).toHaveBeenCalledOnce();
    push.mockRestore();
    document.getElementById("hero")!.remove();
  });

  it("names a social link after its platform, in the order of the admin", () => {
    show();
    const links = [...menu().querySelectorAll("a[target=_blank]")];
    expect(links.map((a) => a.textContent)).toEqual(["GitHub", "X"]);
  });

  it("the appearance menu stays open after a choice, and closes on a click outside, on Escape and on scroll", () => {
    show();
    const look = button("Appearance settings");
    const open = () => {
      fireEvent.click(look);
      expect(look).toHaveAttribute("aria-expanded", "true");
    };
    const closed = () => expect(look).toHaveAttribute("aria-expanded", "false");

    open();
    fireEvent.pointerDown(button("Ember"));
    fireEvent.click(button("Ember"));
    fireEvent.click(button("Dark"));
    expect(document.documentElement.dataset.palette).toBe("ember");
    expect(document.documentElement).toHaveClass("dark");
    expect(button("Ember")).toHaveAttribute("aria-pressed", "true");
    expect(button("Dark")).toHaveAttribute("aria-pressed", "true");
    expect(looks()).toHaveClass("open");

    fireEvent.pointerDown(document.body);
    closed();

    open();
    fireEvent.keyDown(document, { key: "Escape" });
    closed();
    expect(document.activeElement).toBe(look);

    open();
    window.scrollY = 100;
    fireEvent.scroll(window);
    closed();
  });

  it("Escape closes the appearance menu before the menu", () => {
    show();
    fireEvent.click(button("Open menu"));
    fireEvent.click(button("Appearance settings"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(button("Appearance settings")).toHaveAttribute("aria-expanded", "false");
    expect(button("Close menu")).toHaveAttribute("aria-expanded", "true");
  });

  it("Animations off removes `live`, survives a reload, and the menu opens without motion", () => {
    document.documentElement.classList.add("live");
    const first = show();
    fireEvent.click(button("Appearance settings"));
    const animations = () => screen.getByRole("switch", { name: "Animations" });
    expect(animations()).toHaveAttribute("aria-checked", "true");
    fireEvent.click(animations());
    expect(animations()).toHaveAttribute("aria-checked", "false");
    expect(document.documentElement).not.toHaveClass("live");
    // The inline script of layout.tsx reads this before the first paint.
    expect(localStorage.getItem("motion")).toBe("off");

    first.unmount();
    show();
    expect(animations()).toHaveAttribute("aria-checked", "false");

    const frames = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    fireEvent.click(button("Open menu"));
    // No frame has run: the sheet already stands.
    expect((menu().querySelector(".paper") as HTMLElement).style.clipPath).toBe("none");
    frames.mockRestore();
  });
});
