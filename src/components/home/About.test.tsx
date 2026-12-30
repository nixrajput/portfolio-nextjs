import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { About, type AboutProfile } from "./About";

afterEach(cleanup);

const profile: AboutProfile = {
  bio: "I build fast web apps.\n\nI love open source.",
  stats: { years: 4, repos: 120, stars: 250, followers: 87 },
  name: "Ada Lovelace",
  avatarUrl: "/images/nikhil.png",
};

const numbers = (el: HTMLElement) =>
  [...el.querySelectorAll(".stats > div")].map((d) => d.textContent);

describe("About", () => {
  it("keeps the bio word for word", () => {
    const { container } = render(<About profile={profile} />);
    expect([...container.querySelectorAll(".bio p")].map((p) => p.textContent)).toEqual([
      "I build fast web apps.",
      "I love open source.",
    ]);
  });

  it("has the heading in the server HTML as one plain text", () => {
    expect(renderToString(<About profile={profile} />)).toContain(">A bit about me<");
  });

  it("shows the four numbers with + from 100 on", () => {
    const { container } = render(<About profile={profile} />);
    expect(numbers(container)).toEqual([
      "Years of experience4",
      "Public repos120+",
      "GitHub stars250+",
      "GitHub followers87",
    ]);
  });

  it("leaves a missing number out, and never shows it as 0", () => {
    const stats = { years: 4, repos: null, stars: null, followers: 87 };
    const { container } = render(<About profile={{ ...profile, stats }} />);
    expect(numbers(container)).toEqual(["Years of experience4", "GitHub followers87"]);
  });

  it("draws no box without numbers", () => {
    const stats = { years: null, repos: null, stars: null, followers: null };
    const { container } = render(<About profile={{ ...profile, stats }} />);
    expect(container.querySelector(".stats")).toBeNull();
  });

  it("names the portrait button", () => {
    render(<About profile={profile} />);
    expect(
      screen.getByRole("button", { name: "View portrait of Ada Lovelace full size" }),
    ).toHaveAttribute("aria-haspopup", "dialog");
  });

  it.each([
    ["on the screen", 100, false],
    ["below the screen", 2000, true],
  ])("dims the bio only when it starts %s: %i", (_, top, dimmed) => {
    installMatchMedia();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private callback: () => void) {}
        observe() {
          this.callback();
        }
        disconnect() {}
      },
    );
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      top,
      height: 200,
    } as DOMRect);
    document.documentElement.classList.add("live");

    const { container } = render(<About profile={{ ...profile, avatarUrl: "" }} />);
    expect(container.querySelector(".bio")!.classList.contains("scrub")).toBe(dimmed);

    document.documentElement.classList.remove("live");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("works without a portrait", () => {
    const { container } = render(<About profile={{ ...profile, avatarUrl: "" }} />);
    expect(container.querySelector(".face")).toBeNull();
    expect(container.querySelector("#about .bio")).not.toBeNull();
  });
});

describe("About words", () => {
  it("does not split at a non-breaking space, and numbers the words through", () => {
    const { container } = render(
      <About profile={{ ...profile, bio: "Over 10\u00a0000 users.\n\nAnd more." }} />,
    );
    const words = [...container.querySelectorAll<HTMLElement>(".bio .w")];
    expect(words.map((w) => w.textContent)).toEqual([
      "Over",
      "10\u00a0000",
      "users.",
      "And",
      "more.",
    ]);
    expect(words.map((w) => w.style.getPropertyValue("--i"))).toEqual(["0", "1", "2", "3", "4"]);
  });
});
