import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ProjectView } from "@/lib/projects";
import { installMatchMedia } from "@/test/matchMedia";
import { Projects } from "./Projects";

const project = (over: Partial<ProjectView> = {}): ProjectView => ({
  id: 1,
  repo: "siphon",
  title: "siphon",
  customBlurb: null,
  tags: ["CLI"],
  featured: false,
  order: 0,
  hidden: false,
  stars: 2,
  forks: 1,
  language: "Go",
  description: "Back up a database.",
  homepage: null,
  htmlUrl: "https://github.com/nixrajput/siphon",
  coverImage: null,
  screenshots: [],
  kind: null,
  art: null,
  readmeExcerpt: null,
  picture: { type: "later" },
  ...over,
});

/** n list projects with ids and repos of their own. */
const list = (n: number, language = "Go") =>
  Array.from({ length: n }, (_, i) =>
    project({ id: 100 + i, repo: `${language}-${i}`, title: `${language}-${i}`, language }),
  );

const pick = (over: Partial<ProjectView> = {}) =>
  project({
    id: 9,
    repo: "lantern",
    title: "lantern",
    featured: true,
    picture: { type: "svg", svg: '<svg viewBox="0 0 8 8"><g id="p9-a"></g></svg>' },
    ...over,
  });

const row = (title: string) =>
  screen.getByRole("heading", { name: title, hidden: true }).closest("article")!;

beforeEach(() => {
  installMatchMedia();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.className = "";
});

describe("cards", () => {
  test("each link has the project in its name", () => {
    render(<Projects projects={[pick(), project({ homepage: "https://siphon.dev" })]} />);
    for (const name of ["Code: lantern", "Code: siphon", "Live: siphon"]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(screen.getByRole("button", { name: "Quick view: lantern" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Live: lantern" })).toBeNull();
  });

  test("counts show with their own words, and not at all without data", () => {
    render(<Projects projects={[project()]} />);
    expect(screen.getByRole("img", { name: "2 stars" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "1 fork" })).toBeInTheDocument();
    cleanup();
    render(<Projects projects={[project({ stars: null, forks: null })]} />);
    expect(screen.queryByRole("img", { name: /star|fork/ })).toBeNull();
  });

  test("no description, tags or language leaves no empty box", () => {
    render(<Projects projects={[pick({ description: null, tags: [], language: null })]} />);
    const card = row("lantern");
    expect(card.querySelector("p, ul")).toBeNull();
  });

  test("a top pick shows at most 5 tags and counts the others", () => {
    render(<Projects projects={[pick({ tags: ["a", "b", "c", "d", "e", "f"] })]} />);
    const tags = within(row("lantern")).getAllByRole("listitem");
    expect(tags.map((li) => li.textContent)).toEqual(["Go", "a", "b", "c", "d", "+2"]);
  });

  test("a cover picture wins, and a plain tile stands for a project without a drawing", () => {
    render(
      <Projects
        projects={[
          pick({ picture: { type: "cover", src: "/cover.png" } }),
          pick({ id: 10, repo: "bare", title: "bare", picture: { type: "plain" } }),
        ]}
      />,
    );
    expect(row("lantern").querySelector(".art img.cover")).not.toBeNull();
    expect(row("bare").querySelector(".art .plain strong")).toHaveTextContent("bare");
  });

  test("the sizes of the top picks come from their number", () => {
    const picks = [1, 2, 3].map((n) => pick({ id: n, repo: `r${n}`, title: `r${n}` }));
    render(<Projects projects={picks} />);
    expect(["r1", "r2", "r3"].map((t) => row(t).className.match(/w\d+/)![0])).toEqual([
      "w7",
      "w5",
      "w12",
    ]);
  });
});

describe("the list", () => {
  test("no top picks: the list stands alone. No projects: the section shows nothing", () => {
    const { container, unmount } = render(<Projects projects={[project()]} />);
    expect(container.querySelector(".picks")).toBeNull();
    expect(row("siphon")).toHaveClass("proj");
    unmount();
    expect(render(<Projects projects={[]} />).container).toBeEmptyDOMElement();
  });

  test("only top picks: no filter and no list, the GitHub link stays", () => {
    const { container } = render(<Projects projects={[pick()]} />);
    expect(container.querySelector(".sift, .rows")).toBeNull();
    expect(screen.getByRole("link", { name: "View all on GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/nixrajput",
    );
  });

  test("the filter counts only the projects below the top picks", () => {
    render(<Projects projects={[pick(), ...list(2), ...list(1, "Dart")]} />);
    const filter = screen.getByRole("group", { name: "Filter projects by language" });
    const chips = () => within(filter).getAllByRole("button");
    expect(chips().map((b) => b.textContent)).toEqual(["All3", "Go2", "Dart1"]);

    fireEvent.click(chips()[2]!);
    expect(chips()[2]).toHaveAttribute("aria-pressed", "true");
    expect(row("Dart-0")).toBeVisible();
    expect(row("Go-0")).not.toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("1 project shown");
  });

  test("rows below the screen fold to 6, and the button opens and closes them", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
    vi.stubGlobal("scrollBy", vi.fn());
    render(<Projects projects={list(8)} />);
    expect(row("Go-5")).toBeVisible();
    expect(row("Go-6")).not.toBeVisible();

    const all = screen.getByRole("button", { name: "Show all 8" });
    expect(all).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(all);
    expect(row("Go-7")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("8 projects shown");
    fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(row("Go-6")).not.toBeVisible();
  });

  test("a phone folds to 4 rows", () => {
    installMatchMedia({ "(max-width: 799px)": true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
    render(<Projects projects={list(5)} />);
    expect(row("Go-4")).not.toBeVisible();
    expect(screen.getByRole("button", { name: "Show all 5" })).toBeVisible();
  });

  test("rows that are on the screen when the script arrives stay", () => {
    render(<Projects projects={list(8)} />);
    expect(row("Go-7")).toBeVisible();
    expect(screen.getByRole("button", { name: "Show fewer" })).toBeVisible();
  });
});

test("a count from 10 runs up once it is seen, and its text stays true", () => {
  document.documentElement.className = "live";
  render(<Projects projects={[project({ stars: 154, forks: 9 })]} />);
  const [stars, forks] = [...row("siphon").querySelectorAll(".num")];
  expect(stars).toHaveClass("run");
  expect(stars).toHaveAttribute("data-now", "0");
  expect(stars).toHaveTextContent("154");
  expect(forks).not.toHaveClass("run");
});

describe("quick view", () => {
  const open = (title: string) =>
    fireEvent.click(screen.getByRole("button", { name: `Quick view: ${title}` }));
  const dialog = () => screen.getByRole("dialog");

  test("shows the project, and takes the drawing of a top pick from its card", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(
      <Projects projects={[pick({ readmeExcerpt: "From the file.", screenshots: ["/s.png"] })]} />,
    );
    open("lantern");

    expect(dialog()).toHaveAccessibleName("lantern");
    expect(dialog()).toHaveTextContent("Back up a database.");
    expect(dialog()).toHaveTextContent("From the README");
    expect(
      within(dialog()).getByRole("img", { name: "Screenshot of lantern" }),
    ).toBeInTheDocument();
    expect(within(dialog()).getByRole("link", { name: "View code" })).toBeInTheDocument();
    // Its ids are its own, or the drawing goes blank when the card is hidden.
    expect(dialog().querySelector(".panel .art g")).toHaveAttribute("id", "view-p9-a");
    expect(fetch).not.toHaveBeenCalled();
  });

  test("loads the drawing of a list project", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('<svg><g id="r_x-a"></g></svg>', { status: 200 })),
    );
    render(<Projects projects={[project()]} />);
    open("siphon");

    await waitFor(() =>
      expect(dialog().querySelector(".panel .art g")).toHaveAttribute("id", "view-r_x-a"),
    );
    expect(fetch).toHaveBeenCalledWith("/art/siphon");
  });

  test.each([
    ["an error status", async () => new Response("no", { status: 404 })],
    ["no connection", async () => Promise.reject(new TypeError("offline"))],
  ])("%s gives the plain tile", async (_, answer) => {
    vi.stubGlobal("fetch", vi.fn(answer));
    render(<Projects projects={[project()]} />);
    open("siphon");

    await waitFor(() =>
      expect(dialog().querySelector(".panel .art .plain strong")).toHaveTextContent("siphon"),
    );
  });

  test("a click on a row opens it, a click on a link does not", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    render(<Projects projects={[project()]} />);
    fireEvent.click(screen.getByRole("link", { name: "Code: siphon" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(row("siphon"));
    expect(dialog()).toHaveAccessibleName("siphon");
  });

  test("Escape and the close button close it, and the focus goes back", async () => {
    render(<Projects projects={[pick()]} />);
    for (const shut of [
      () => fireEvent.keyDown(document.activeElement!, { key: "Escape" }),
      () => fireEvent.click(within(dialog()).getByRole("button", { name: "Close" })),
    ]) {
      open("lantern");
      expect(document.documentElement).toHaveClass("locked");
      shut();
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Quick view: lantern" })).toHaveFocus(),
      );
      expect(document.documentElement).not.toHaveClass("locked");
    }
  });
});
