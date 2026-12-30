import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ProjectView } from "@/lib/projects";
import { installMatchMedia } from "@/test/matchMedia";
import { Projects } from "./Projects";
import { ProjectsBrowser } from "./ProjectsBrowser";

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
  sessionStorage.clear();
  delete window.projectsMoved;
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

  test("the status names the choice, so two equal numbers are both read out", () => {
    render(<Projects projects={[...list(1, "Dart"), ...list(1, "PHP")]} />);
    const status = screen.getByRole("status");
    fireEvent.click(screen.getByRole("button", { name: /^Dart/ }));
    expect(status).toHaveTextContent("Dart: 1 project shown");
    fireEvent.click(screen.getByRole("button", { name: /^PHP/ }));
    expect(status).toHaveTextContent("PHP: 1 project shown");
  });

  test("the pill goes to the chosen chip", () => {
    // jsdom has no layout: each chip gets a width and a place of its own.
    const at = (el: HTMLElement) => [...(el.parentElement?.children ?? [])].indexOf(el) * 100;
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return at(this);
    });
    const { container } = render(<Projects projects={list(2)} />);
    const pill = () => container.querySelector<HTMLElement>(".sift .pill")!.style.clipPath;
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    const before = pill();
    fireEvent.click(screen.getByRole("button", { name: /^Go/ }));
    expect(pill()).not.toBe(before);
    expect(pill()).toContain("100px)");
  });

  test("rows that are on the screen when the script arrives stay", () => {
    render(<Projects projects={list(8)} />);
    expect(row("Go-7")).toBeVisible();
    expect(screen.getByRole("button", { name: "Show fewer" })).toBeVisible();
  });
});

describe("a return to the page", () => {
  const came = (type: string, name = location.href) =>
    vi
      .spyOn(performance, "getEntriesByType")
      .mockReturnValue([{ type, name } as unknown as PerformanceEntry]);
  /** The history entry the page is on. */
  const entry = (key: string) => vi.stubGlobal("navigation", { currentEntry: { key } });
  const left = (all: boolean, key = "a", language = "All", y = 3000) =>
    sessionStorage.setItem(`projects-list ${key}`, JSON.stringify({ all, language, y }));
  /** Every row is above the screen, as on a reload far down the page. */
  const above = (top = -5000) => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top } as DOMRect);
    vi.stubGlobal("scrollTo", vi.fn());
  };
  const projects = [...list(8), ...list(2, "Dart")];

  test.each(["reload", "back_forward"])("%s: the list and the page come back", async (type) => {
    above();
    came(type);
    entry("a");
    left(false);
    render(<Projects projects={projects} />);
    expect(row("Go-6")).not.toBeVisible();
    expect(screen.getByRole("button", { name: "Show all 10" })).toBeVisible();
    // Not window.scrollY: the browser may still be on its way there, with a smooth scroll.
    const there = { top: 3000, behavior: "instant" };
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(there);
    // And once more two frames on: a smooth scroll that was on its way can still add to the first.
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledTimes(2));
    expect(window.scrollTo).toHaveBeenLastCalledWith(there);
    fireEvent.click(screen.getByRole("button", { name: /^Dart/ }));
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
  });

  test("each history entry keeps its own list, choice and place", () => {
    above();
    came("back_forward");
    entry("a");
    const first = render(<Projects projects={projects} />);
    fireEvent.click(screen.getByRole("button", { name: /^Dart/ }));
    vi.spyOn(window, "scrollY", "get").mockReturnValue(1234);
    fireEvent(window, new Event("pagehide"));
    expect(JSON.parse(sessionStorage.getItem("projects-list a")!)).toEqual({
      all: true,
      language: "Dart",
      y: 1234,
    });
    first.unmount();

    // Another entry, for example the same address one step later: nothing is kept for it.
    entry("b");
    const second = render(<Projects projects={projects} />);
    expect(screen.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
    second.unmount();

    entry("a");
    render(<Projects projects={projects} />);
    expect(screen.getByRole("button", { name: /^Dart/ })).toHaveAttribute("aria-pressed", "true");
    expect(row("Go-0")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    expect(row("Go-7")).toBeVisible();
  });

  test("a browser without entry keys still keeps the list", () => {
    above();
    came("reload");
    vi.stubGlobal("navigation", undefined);
    left(false, "");
    render(<Projects projects={projects} />);
    expect(row("Go-6")).not.toBeVisible();
  });

  test("without entry keys, a later visit from another page takes nothing", () => {
    above();
    came("reload", new URL("/testimonials/new", location.href).href);
    vi.stubGlobal("navigation", undefined);
    left(false, "");
    render(<Projects projects={projects} />);
    expect(row("Go-7")).toBeVisible();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  test("a new visit does not take the old choice", () => {
    above();
    came("navigate");
    entry("a");
    left(false, "a", "Dart");
    render(<Projects projects={projects} />);
    expect(row("Go-7")).toBeVisible();
    expect(screen.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("a visitor who has moved already stays where they are", async () => {
    above();
    came("reload");
    entry("a");
    left(false, "a", "Dart");
    window.projectsMoved = true;
    render(<Projects projects={projects} />);
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(window.scrollTo).not.toHaveBeenCalled();
    // The list is above the screen: a new shape there would move what they look at.
    expect(row("Go-7")).toBeVisible();
    expect(screen.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("a visitor who has moved above the list still finds it as it was", () => {
    above(5000);
    came("reload");
    entry("a");
    left(true);
    window.projectsMoved = true;
    render(<Projects projects={projects} />);
    expect(row("Go-7")).toBeVisible();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  test("a language that is gone by now gives all of the list", () => {
    above();
    came("reload");
    entry("a");
    left(true, "a", "COBOL");
    render(<Projects projects={projects} />);
    expect(screen.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
    expect(row("Go-7")).toBeVisible();
  });
});

test("a count on the screen is painted already: it does not drop to 0", () => {
  document.documentElement.className = "live";
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 100 } as DOMRect);
  render(<Projects projects={[project({ stars: 154 })]} />);
  const stars = row("siphon").querySelector(".num")!;
  expect(stars).not.toHaveClass("run");
  expect(stars).not.toHaveAttribute("data-now");
});

test("a script before the bundles notes that the visitor has moved", () => {
  const { container } = render(<Projects projects={[project()]} />);
  // React does not run a script it renders: the test runs it as the parser would.
  new Function(container.querySelector("script")!.textContent!)();
  expect(window.projectsMoved).toBe(false);
  window.dispatchEvent(new Event("wheel"));
  expect(window.projectsMoved).toBe(true);
});

test("the client part gets no drawing text", () => {
  const section = Projects({ projects: [pick(), project()] });
  const find = (node: unknown): { projects: ProjectView[] } | undefined => {
    if (Array.isArray(node)) return node.map(find).find(Boolean);
    const el = node as { type?: unknown; props?: { children?: unknown } } | null;
    if (el?.type === ProjectsBrowser) return el.props as { projects: ProjectView[] };
    return el?.props && find(el.props.children);
  };
  const sent = find(section)!.projects;
  expect(sent.map((p) => p.picture.type)).toEqual(["later", "later"]);
  expect(JSON.stringify(sent)).not.toContain("<svg");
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

  test("the copy of the card that flies has its own ids and no Tab stops", () => {
    render(<Projects projects={[pick({ homepage: "https://siphon.dev" })]} />);
    open("lantern");
    const twin = document.querySelector(".twin")!;
    expect(twin.querySelector("g")).toHaveAttribute("id", "twin-p9-a");
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    const stops = [...twin.querySelectorAll("a, button")];
    expect(stops).toHaveLength(3);
    for (const el of stops) expect(el).toHaveAttribute("tabindex", "-1");
  });

  test("Option and Tab go round too", () => {
    render(<Projects projects={[pick({ homepage: "https://siphon.dev" })]} />);
    open("lantern");
    const stops = [...dialog().querySelectorAll<HTMLElement>(".panel a, .panel button")];
    stops.at(-1)!.focus();
    // Radix leaves Tab with the Option key alone, and Safari moves between links with just that.
    fireEvent.keyDown(stops.at(-1)!, { key: "Tab", altKey: true });
    expect(stops[0]).toHaveFocus();
    fireEvent.keyDown(stops[0]!, { key: "Tab", altKey: true, shiftKey: true });
    expect(stops.at(-1)).toHaveFocus();
  });

  test("a late drawing does not land in another project's view", async () => {
    const answers: ((body: string) => void)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () => new Promise<Response>((done) => answers.push((body) => done(new Response(body)))),
      ),
    );
    render(<Projects projects={list(2)} />);
    open("Go-0");
    fireEvent.click(within(dialog()).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    open("Go-1");
    await act(async () => answers[0]!('<svg><g id="late"></g></svg>'));
    expect(dialog().querySelector(".panel .art svg")).toBeNull();
    expect(dialog().querySelector(".panel .art .plain strong")).toHaveTextContent("Go-1");
  });

  test("a row that folded away behind the dialog: it shuts at once, the focus goes to the button", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
    vi.stubGlobal("scrollBy", vi.fn());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    render(<Projects projects={list(8)} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all 8" }));
    open("Go-7");
    fireEvent.click(screen.getByRole("button", { name: "Show fewer", hidden: true }));
    // With motion on, the card would fly back first. jsdom has no frames to fly with.
    document.documentElement.classList.add("live");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    return waitFor(() => expect(screen.getByRole("button", { name: "Show all 8" })).toHaveFocus());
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
