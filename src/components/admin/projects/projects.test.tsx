import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/lib/admin-error";
import type { AdminProject } from "@/lib/admin-projects";
import { ART_KINDS } from "@/lib/art/kind";
import type { Drawings } from "@/lib/art/read";
import { Ask } from "../kit/Ask";
import { pageNote, PageNote } from "../kit/Note";
import { Toasts } from "../kit/Toasts";
import { addTags, blank, changesOf, draftOf, errorsOf, viewOfDraft } from "./draft";
import { ProjectEditor } from "./ProjectEditor";
import { ProjectList } from "./ProjectList";
import { refusal } from "./upload";

const actions = vi.hoisted(() => ({
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
  reorderProjects: vi.fn(),
  restoreDeleted: vi.fn(),
  saveProject: vi.fn(),
  send: vi.fn(),
}));
vi.mock("@/app/admin/actions", () => actions);
vi.mock("@/app/admin/projects/save", () => ({ saveProject: actions.saveProject }));
vi.mock("./upload", async (original) => ({ ...(await original<object>()), send: actions.send }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/projects",
}));

const svg = (id: string) => `<svg viewBox="0 0 4 4"><g id="${id}"/></svg>`;
const drawings: Drawings = {
  arts: Object.fromEntries(
    ["alpha", "beta", ...Array.from({ length: 8 }, (_, i) => `art${i}`)].map((n) => [n, svg(n)]),
  ),
  kinds: Object.fromEntries(
    ART_KINDS.map((k) => [
      k,
      `<svg id="${k}"><text x="1" style="font-size:20px" data-room="200">{{name}}</text></svg>`,
    ]),
  ) as Drawings["kinds"],
};

const project = (id: number, title: string, over: Partial<AdminProject> = {}): AdminProject => ({
  id,
  repo: title.toLowerCase(),
  title,
  customBlurb: null,
  tags: [],
  featured: false,
  order: id,
  hidden: false,
  coverImage: null,
  screenshots: [],
  kind: null,
  art: null,
  stars: null,
  forks: null,
  language: null,
  description: null,
  homepage: null,
  htmlUrl: null,
  readmeExcerpt: null,
  about: null,
  uploaded: false,
  own: false,
  picture: { type: "svg", svg: svg(`p${id}-a`) },
  ...over,
});
const ALPHA = project(1, "Alpha", { featured: true, art: "alpha", own: true, tags: ["CLI"] });
const BETA = project(2, "Beta", { language: "Dart" });
const GAMMA = project(3, "Gamma", { hidden: true, featured: true });
const ALL = [ALPHA, BETA, GAMMA];

const no = (kind: "server" | "signed-out" | "gone" | "invalid", message = "x"): ActionResult => ({
  ok: false,
  kind,
  message,
});
const outlets = (
  <>
    <PageNote />
    <Toasts />
    <Ask />
  </>
);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => userEvent.click(button(name));
const toggle = (name: string) => screen.getByRole("switch", { name });

beforeEach(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia = (() => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  for (const action of Object.values(actions)) action.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  act(() => pageNote(null));
  cleanup();
});

describe("the list", () => {
  const list = (projects = ALL) =>
    render(
      <>
        <ProjectList projects={projects} />
        {outlets}
      </>,
    );
  const section = (name: string) =>
    within(screen.getByRole("heading", { name }).closest("section")!);

  it("shows visible top picks as cards and everything else in the list", () => {
    list();
    expect(section("Top picks").getByText("Alpha")).toBeInTheDocument();
    expect(section("Top picks").queryByText("Gamma")).toBeNull();
    expect(section("More projects").getByText("Beta")).toBeInTheDocument();
    expect(section("More projects").getByText("Hidden")).toBeInTheDocument();
  });

  it("says that there are no projects yet, without search or filter", () => {
    list([]);
    expect(screen.getByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add project" })).toHaveAttribute(
      "href",
      "/admin/projects/new",
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("the search switches the moving of cards off", async () => {
    list();
    expect(button("Move Alpha")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "dart");
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
    expect(screen.getByText("To change the order, show all projects.")).toBeInTheDocument();
    expect(screen.getByText("1 project shown")).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).toBeNull();
  });

  it("nothing found: says for what, and shows all again", async () => {
    list();
    await click(/^Hidden/);
    await userEvent.type(screen.getByRole("searchbox"), "zz");
    expect(screen.getByRole("heading", { name: 'Nothing found for "zz"' })).toBeInTheDocument();
    await click("Show all projects");
    expect(screen.getByText("3 projects shown")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveFocus();
  });

  it("filters hidden projects and those without an own picture", async () => {
    list();
    await click(/^Hidden/);
    expect(screen.getByText("1 project shown")).toBeInTheDocument();
    expect(screen.getByText("Gamma")).toBeInTheDocument();
    await click(/^No own picture/);
    expect(screen.getByText("2 projects shown")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
  });

  it("a switch sends only its own field, moves the card, keeps the focus and has Undo", async () => {
    list();
    toggle("Top pick: Beta").focus();
    await userEvent.keyboard("{Enter}");
    expect(actions.updateProject).toHaveBeenCalledWith(2, { featured: true });
    expect(section("Top picks").getByText("Beta")).toBeInTheDocument();
    expect(toggle("Top pick: Beta")).toHaveFocus();
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(actions.updateProject).toHaveBeenLastCalledWith(2, { featured: false });
    expect(section("More projects").getByText("Beta")).toBeInTheDocument();
  });

  it("a refused switch goes back and says so", async () => {
    actions.updateProject.mockResolvedValue(no("server"));
    list();
    await userEvent.click(toggle("On the site: Beta"));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't change Beta");
    expect(toggle("On the site: Beta")).toBeChecked();
  });

  it("new rows from the server keep a switch that is still on its way, and drop the others", async () => {
    let answer: (result: ActionResult) => void = () => {};
    actions.updateProject.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const view = list();
    await userEvent.click(toggle("On the site: Beta"));
    const again = (rows: AdminProject[]) =>
      view.rerender(
        <>
          <ProjectList projects={rows} />
          {outlets}
        </>,
      );
    again([...ALL]);
    expect(toggle("On the site: Beta")).not.toBeChecked();
    await act(async () => answer({ ok: true }));
    again([ALPHA, { ...BETA, hidden: true }, GAMMA]);
    // Another tab shows it again.
    again([...ALL]);
    expect(toggle("On the site: Beta")).toBeChecked();
  });

  it("asks before it deletes, can hide instead, and gives Undo", async () => {
    actions.deleteProject.mockResolvedValue({ ok: true, undo: "sealed" });
    list();
    await click("Delete Beta");
    expect(screen.getByRole("alertdialog")).toHaveAccessibleName("Delete Beta?");
    expect(button("Keep it")).toHaveFocus();
    await click("Keep it");
    expect(actions.deleteProject).not.toHaveBeenCalled();
    expect(button("Delete Beta")).toHaveFocus();

    await click("Delete Beta");
    await click("Hide it instead");
    expect(actions.updateProject).toHaveBeenCalledWith(2, { hidden: true });

    await click("Delete Gamma");
    expect(screen.queryByRole("button", { name: "Hide it instead" })).toBeNull();
    await click("Delete");
    expect(actions.deleteProject).toHaveBeenCalledWith(3);
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(actions.restoreDeleted).toHaveBeenCalledWith("sealed");
  });

  it("moves a card by keyboard and saves only the numbers of its group", async () => {
    list();
    button("Move Beta").focus();
    await userEvent.keyboard("{Enter}{ArrowDown}{Enter}");
    expect(actions.reorderProjects).toHaveBeenCalledWith({
      items: [
        { id: 3, order: 2 },
        { id: 2, order: 3 },
      ],
    });
  });

  it("a picture lives under the mouse and with the focus, only while motion is on", () => {
    list([project(1, "Alpha", { picture: { type: "svg", svg: svg("a") } })]);
    const art = document.querySelector(".art")!;
    act(() => toggle("Top pick: Alpha").focus());
    expect(art).not.toHaveClass("play");
    act(() => toggle("Top pick: Alpha").blur());
    document.documentElement.classList.add("live");
    act(() => toggle("Top pick: Alpha").focus());
    expect(art).toHaveClass("play");
    act(() => toggle("Top pick: Alpha").blur());
    expect(art).not.toHaveClass("play");
    document.documentElement.classList.remove("live");
  });
});

describe("the editor", () => {
  const edit = (of: AdminProject | null = ALPHA) =>
    render(
      <>
        <ProjectEditor
          project={of}
          others={ALL.filter((p) => p.id !== of?.id)}
          drawings={drawings}
        />
        {outlets}
      </>,
    );
  const field = (name: string) => screen.getByLabelText(name);
  const sent = () => actions.saveProject.mock.calls.at(-1)!;
  const save = async () =>
    userEvent.click(await screen.findByRole("button", { name: /^(Save changes|Try again)$/ }));
  const choose = (file: File) =>
    fireEvent.change(document.querySelector('.picker input[type="file"]')!, {
      target: { files: [file] },
    });
  const file = (name: string, type: string) => new File(["x"], name, { type });

  it("saves only what changed", async () => {
    edit();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    await userEvent.type(field("Title"), "!");
    await save();
    expect(sent()).toEqual([1, { title: "Alpha!" }]);
    expect(await screen.findByText(/^Saved at /)).toBeInTheDocument();
    await userEvent.type(field("Your own text"), "Hi");
    await save();
    expect(sent()).toEqual([1, { customBlurb: "Hi" }]);
  });

  it("a failed save keeps the text and says what happened", async () => {
    actions.saveProject.mockResolvedValue(no("server"));
    edit();
    await userEvent.type(field("Title"), "!");
    await save();
    expect(await screen.findByText(/We couldn't save Alpha/)).toBeInTheDocument();
    expect(field("Title")).toHaveValue("Alpha!");
    actions.saveProject.mockRejectedValue(new TypeError("fetch failed"));
    await save();
    expect(await screen.findByText(/You are offline/)).toBeInTheDocument();
    expect(field("Title")).toHaveValue("Alpha!");
  });

  it("a wrong field says why, gets the focus and sends nothing", async () => {
    edit();
    await userEvent.clear(field("GitHub repository"));
    await userEvent.type(field("GitHub repository"), "BETA");
    await save();
    expect(actions.saveProject).not.toHaveBeenCalled();
    const repo = field("GitHub repository");
    expect(repo).toHaveFocus();
    expect(repo).toHaveAccessibleDescription(/Another project already uses this repository/);
    await userEvent.type(repo, "2");
    expect(repo).not.toBeInvalid();
  });

  it("a new project starts empty, and the redirect after it counts as saved", async () => {
    actions.saveProject.mockRejectedValue(
      Object.assign(new Error("x"), { digest: "NEXT_REDIRECT;replace;/admin/projects/delta;303;" }),
    );
    edit(null);
    await userEvent.type(field("GitHub repository"), "delta");
    await userEvent.type(field("Title"), "Delta");
    await save();
    expect(sent()[0]).toBeNull();
    expect(sent()[1]).toMatchObject({ repo: "delta", title: "Delta", order: 4, artSvg: null });
    expect(await screen.findByText("Project added")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("tags: Enter, a comma, leaving the field, Backspace and Discard", async () => {
    edit();
    const tags = field("Tags");
    await userEvent.type(tags, "Rust{Enter}cli,Go,Web");
    await userEvent.tab();
    const chips = () => [...document.querySelectorAll(".chip")].map((c) => c.textContent);
    expect(chips()).toEqual(["CLI", "Rust", "Go", "Web"]);
    await userEvent.type(tags, "{Backspace}");
    await click("Remove Rust");
    expect(chips()).toEqual(["CLI", "Go"]);
    await click("Discard");
    expect(chips()).toEqual(["CLI"]);
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
  });

  it("the picker shows every drawing and kind as a living picture, by keyboard too", async () => {
    document.documentElement.classList.add("live");
    edit();
    const cells = () => [...document.querySelectorAll<HTMLElement>(".cell")];
    expect(cells()).toHaveLength(8);
    expect(cells()[0]).toHaveTextContent("Made for this project");
    await click("Show all 10");
    expect(cells()).toHaveLength(10);
    act(() => cells()[1]!.focus());
    expect(cells()[1]!.querySelector(".art")).toHaveClass("play");
    await click("Drawing by kind");
    expect(cells()).toHaveLength(ART_KINDS.length);
    for (const cell of cells())
      expect(cell.querySelector(".art > svg")).toHaveTextContent(/alpha/i);
    // No id stands twice on the page.
    const ids = [...document.querySelectorAll(".art [id], .art > svg[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    cells()[2]!.focus();
    await userEvent.keyboard("{Enter}");
    expect(cells()[2]).toHaveAttribute("aria-pressed", "true");
    document.documentElement.classList.remove("live");
  });

  it("marks the drawing that shows by itself, and a picked kind takes the mark away", async () => {
    edit({ ...ALPHA, art: null });
    expect(button(/^Alpha/)).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector(".look-side .art #me-alpha")).not.toBeNull();
    await click("Drawing by kind");
    await userEvent.click(screen.getAllByRole("button", { name: "API" }).at(-1)!);
    expect(document.querySelector(".look-side .art > #me-api")).not.toBeNull();
    await click("Our art");
    expect(button(/^Alpha/)).toHaveAttribute("aria-pressed", "false");
    await save();
    expect(sent()[1]).toEqual({ kind: "api" });
  });

  it("a choice clears the fields that would win over it", async () => {
    const full = { coverImage: "https://nixrajput.com/a.png", uploaded: true, art: "beta" };
    edit({ ...ALPHA, ...full, picture: { type: "cover", src: full.coverImage } });
    await click("Drawing by kind");
    await userEvent.click(screen.getAllByRole("button", { name: "API" }).at(-1)!);
    await save();
    expect(sent()[1]).toEqual({ coverImage: null, art: null, artSvg: null, kind: "api" });
    await click("Our art");
    await click(/^beta/i);
    await save();
    expect(sent()[1]).toEqual({ coverImage: null, art: "beta", artSvg: null });
  });

  it("a stored drawing never travels back to the server", async () => {
    edit({ ...ALPHA, art: null, uploaded: true, picture: { type: "svg", svg: svg("mine") } });
    expect(button("Your art")).toBeInTheDocument();
    await userEvent.type(field("Title"), "!");
    await save();
    expect(sent()[1]).toEqual({ title: "Alpha!" });
  });

  it("an SVG becomes art, a picture becomes a cover", async () => {
    edit();
    await click("Upload your own");
    actions.send.mockResolvedValue(svg("fresh"));
    choose(file("a.svg", "image/svg+xml"));
    expect(await screen.findByRole("button", { name: "Your art" })).toBeInTheDocument();
    expect(actions.send.mock.calls[0]![1]).toBe("art");
    await save();
    expect(sent()[1]).toEqual({ coverImage: null, art: null, artSvg: svg("fresh") });

    actions.send.mockResolvedValue("https://nixrajput.com/new.png");
    choose(file("a.png", "image/png"));
    expect(await screen.findByRole("button", { name: "Your cover image" })).toBeInTheDocument();
    expect(actions.send.mock.calls[1]![1]).toBe("projects");
    await save();
    expect(sent()[1]).toEqual({
      coverImage: "https://nixrajput.com/new.png",
      art: null,
      artSvg: null,
    });
  });

  it("a refused SVG says why and keeps the old picture", async () => {
    edit();
    await click("Upload your own");
    actions.send.mockRejectedValue(new Error("This SVG has no size. Export it with a viewBox."));
    choose(file("a.svg", "image/svg+xml"));
    expect(await screen.findByRole("alert")).toHaveTextContent("This SVG has no size.");
    expect(document.querySelector(".look-side .art #me-alpha")).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull());
    choose(file("a.txt", "text/plain"));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose an SVG for art");
    expect(actions.send).toHaveBeenCalledOnce();
  });

  it("a choice made during an upload wins over the upload", async () => {
    let arrive: (text: string) => void = () => {};
    actions.send.mockReturnValue(new Promise<string>((resolve) => (arrive = resolve)));
    edit();
    await click("Upload your own");
    choose(file("a.svg", "image/svg+xml"));
    expect(await screen.findByRole("progressbar")).toHaveAccessibleName("Uploading a.svg");
    await click("Our art");
    await click(/^beta/i);
    await act(async () => arrive(svg("late")));
    await save();
    expect(sent()[1]).toEqual({ coverImage: null, art: "beta", artSvg: null });
  });

  it("a cover that arrives after Discard changes nothing", async () => {
    let arrive: (text: string) => void = () => {};
    actions.send.mockReturnValue(new Promise<string>((resolve) => (arrive = resolve)));
    edit();
    await click("Upload your own");
    choose(file("a.png", "image/png"));
    await click("Discard");
    await act(async () => arrive("https://nixrajput.com/late.png"));
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    expect(document.querySelector('.look-side img[src*="late.png"]')).toBeNull();
  });

  it("a link must lead to a picture that the site can show", async () => {
    edit();
    await click("Upload your own");
    const link = field("Link of a cover image");
    await userEvent.type(link, "https://example.test/a.png{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Upload the file instead.");
    expect(link).toHaveValue("https://example.test/a.png");
    await userEvent.clear(link);
    await userEvent.type(link, "https://nixrajput.com/a.png{Enter}");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(button("Your cover image")).toBeInTheDocument();
  });

  it("screenshots: those that arrive stay, also when the next one fails; order and focus", async () => {
    edit();
    const shots = () => [...document.querySelectorAll(".shots2 span")].map((s) => s.textContent);
    actions.send
      .mockResolvedValueOnce("https://nixrajput.com/1.png")
      .mockResolvedValueOnce("https://nixrajput.com/2.png")
      .mockRejectedValueOnce(new Error('We couldn\'t upload "3.png". Try again.'));
    fireEvent.change(document.querySelector('input[type="file"][multiple]')!, {
      target: { files: ["1.png", "2.png", "3.png"].map((name) => file(name, "image/png")) },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent('We couldn\'t upload "3.png"');
    expect(shots()).toHaveLength(2);
    await click("Move screenshot 1 down");
    expect(shots()).toEqual(["https://nixrajput.com/2.png", "https://nixrajput.com/1.png"]);
    expect(button("Move screenshot 2 up")).toHaveFocus();
    await click("Remove screenshot 2");
    await click("Remove screenshot 1");
    expect(button("Add screenshots")).toHaveFocus();
  });

  it("the preview says the place, and shows the card before it is saved", async () => {
    edit(BETA);
    const look = within(screen.getByRole("complementary", { name: "Preview of the card" }));
    expect(look.getByText("Place 1 of 1 in the list")).toBeInTheDocument();
    await userEvent.click(toggle("Top pick, with a large card"));
    expect(look.getByText("Top pick 2 of 2")).toBeInTheDocument();
    await userEvent.type(field("Title"), "2");
    await waitFor(() => expect(document.querySelector(".pick h3")).toHaveTextContent("Beta2"));
    await userEvent.click(toggle("Visible on the site"));
    expect(look.getByText("Hidden. Nobody sees this card.")).toBeInTheDocument();
  });
});

describe("the draft", () => {
  it("keeps the text of a typed name out of the markup", () => {
    const draft = { ...blank(0), title: `<img src=x onerror=alert(1)>`, kind: "web" as const };
    const { picture } = viewOfDraft(draft, null, drawings, "me-");
    expect(picture).toMatchObject({ type: "svg", svg: expect.not.stringContaining("<img") });
  });

  it("sends nothing for a draft without changes, and all of a new one", () => {
    expect(changesOf(draftOf(ALPHA), draftOf(ALPHA))).toEqual({});
    expect(changesOf(blank(3), null)).toMatchObject({ order: 3, tags: [], customBlurb: null });
  });

  it("takes a picture under 4 MB", () => {
    const file = (size: number) =>
      Object.defineProperty(new File(["x"], "a.png", { type: "image/png" }), "size", {
        value: size,
      });
    expect(refusal(file(4 * 1024 * 1024 - 1), true)).toBeNull();
    expect(refusal(file(4 * 1024 * 1024), true)).toContain("Choose a picture under 4 MB.");
  });

  it("splits tags and leaves out repeats", () => {
    expect(addTags(["Go"], " go, Rust,,rust , C++")).toEqual(["Go", "Rust", "C++"]);
  });

  it.each([
    [{ repo: "" }, "repo"],
    [{ repo: "https://github.com/a/b" }, "repo"],
    [{ repo: "new" }, "repo"],
    [{ repo: ".." }, "repo"],
    [{ title: "  " }, "title"],
    [{ order: "-1" }, "order"],
    [{ order: "1.5" }, "order"],
  ])("%o is wrong in %s", (over, key) => {
    expect(Object.keys(errorsOf({ ...draftOf(ALPHA), ...over }, []))).toEqual([key]);
  });
});
