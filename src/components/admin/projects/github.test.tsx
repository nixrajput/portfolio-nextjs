import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { GithubOffers, Offer } from "@/app/api/admin/github-repos/route";
import { Ask } from "../kit/Ask";
import { Toasts } from "../kit/Toasts";
import { AddFromGithub } from "./AddFromGithub";

const actions = vi.hoisted(() => ({ addProjects: vi.fn(), fillEmptyTags: vi.fn() }));
vi.mock("@/app/admin/actions", () => actions);

const offer = (repo: string, over: Partial<Offer> = {}): Offer => ({
  repo,
  title: `Title ${repo}`,
  language: "Go",
  description: `About ${repo}`,
  tags: ["CLI"],
  drawn: false,
  ...over,
});
const github = vi.fn<typeof fetch>();
const give = (body: Partial<GithubOffers>, status = 200) =>
  github.mockResolvedValueOnce(
    new Response(JSON.stringify({ repos: [], untagged: [], ...body }), { status }),
  );
const THREE = [offer("a", { drawn: true }), offer("b"), offer("c", { drawn: true, tags: [] })];

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => userEvent.click(button(name));
const box = (name: string) => screen.getByRole("checkbox", { name });
async function open() {
  render(
    <>
      <AddFromGithub />
      <Toasts />
      <Ask />
    </>,
  );
  await click("Add from GitHub");
}

beforeEach(() => {
  github.mockReset();
  vi.stubGlobal("fetch", github);
  actions.addProjects.mockReset().mockResolvedValue({ ok: true, count: 2 });
  actions.fillEmptyTags.mockReset().mockResolvedValue({ ok: true, count: 1 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("chooses those with a drawing, and adds them with the title that he typed", async () => {
  give({ repos: THREE });
  await open();
  expect(await screen.findByRole("checkbox", { name: "a" })).toBeChecked();
  expect(box("b")).not.toBeChecked();
  expect(screen.getByText("Title: Title b")).toBeInTheDocument();
  expect(screen.queryByLabelText("Title of b")).toBeNull();
  const title = screen.getByLabelText("Title of a");
  await userEvent.clear(title);
  await userEvent.type(title, "My A");
  await click("Add 2 projects");
  expect(actions.addProjects).toHaveBeenCalledWith({
    projects: [
      { repo: "a", title: "My A", tags: ["CLI"] },
      { repo: "c", title: "Title c", tags: [] },
    ],
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(
    screen.getByText("2 projects added. They are hidden until you switch them on."),
  ).toBeInTheDocument();
  expect(button("Add from GitHub")).toHaveFocus();
});

it("says how many, in the button and for those that were there already", async () => {
  give({ repos: THREE });
  await open();
  await userEvent.click(await screen.findByRole("checkbox", { name: "a" }));
  expect(button("Add 1 project")).toBeEnabled();
  await userEvent.click(box("c"));
  expect(button("Add projects")).toBeDisabled();
  await userEvent.click(box("b"));
  await userEvent.click(box("a"));
  actions.addProjects.mockResolvedValue({ ok: true, count: 1 });
  await click("Add 2 projects");
  expect(
    await screen.findByText(
      "1 project added, 1 was in your list already. It is hidden until you switch it on.",
    ),
  ).toBeInTheDocument();
});

it("a repository with the name of something in JavaScript is added like any other", async () => {
  give({ repos: [offer("constructor", { drawn: true })] });
  await open();
  await userEvent.click(await screen.findByRole("button", { name: "Add 1 project" }));
  expect(actions.addProjects).toHaveBeenCalledWith({
    projects: [{ repo: "constructor", title: "Title constructor", tags: ["CLI"] }],
  });
});

it("an empty title stops the save and gets the focus", async () => {
  give({ repos: THREE });
  await open();
  const title = await screen.findByLabelText("Title of c");
  await userEvent.clear(title);
  await click("Add 2 projects");
  expect(title).toHaveFocus();
  expect(title).toHaveAccessibleDescription("Enter a title.");
  expect(actions.addProjects).not.toHaveBeenCalled();
});

it.each([
  [{ ok: false, kind: "server", message: "x" }, "Your choices are still here. Try again."],
  [{ ok: false, kind: "signed-out", message: "x" }, "You are signed out."],
  [new TypeError("Failed to fetch"), "You are offline."],
])("a failed save keeps every choice (%o)", async (failed, text) => {
  give({ repos: THREE });
  await open();
  await userEvent.click(await screen.findByRole("checkbox", { name: "b" }));
  await userEvent.type(screen.getByLabelText("Title of b"), "!");
  if (failed instanceof Error) actions.addProjects.mockRejectedValueOnce(failed);
  else actions.addProjects.mockResolvedValueOnce(failed);
  await click("Add 3 projects");
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't add the projects");
  expect(screen.getByRole("alert")).toHaveTextContent(text);
  expect(screen.getByLabelText("Title of b")).toHaveValue("Title b!");
  expect(button("Add 3 projects")).toHaveFocus();
  await click("Add 3 projects");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it.each([
  [502, "GitHub did not answer.", false],
  [500, "Something went wrong.", false],
  [401, "You are signed out.", true],
])("the list fails with %i: it says so, and tries again", async (status, text, login) => {
  give({}, status);
  await open();
  expect(await screen.findByRole("alert")).toHaveTextContent(text);
  expect(!!screen.queryByRole("link", { name: "Login with GitHub" })).toBe(login);
  expect(screen.queryByText("Nothing left to add")).toBeNull();
  give({ repos: THREE });
  await click("Try again");
  expect(screen.getByRole("heading", { name: "Add from GitHub" })).toHaveFocus();
  expect(await screen.findByRole("checkbox", { name: "a" })).toBeChecked();
});

it("offline, and nothing left to add", async () => {
  github.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await open();
  expect(await screen.findByRole("alert")).toHaveTextContent("You are offline.");
  give({});
  await click("Try again");
  expect(await screen.findByRole("heading", { name: "Nothing left to add" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Add \d|^Add projects/ })).toBeNull();
});

it("asks before it throws choices away, and not without any", async () => {
  give({ repos: THREE });
  await open();
  await userEvent.click(await screen.findByRole("checkbox", { name: "b" }));
  await click("Cancel");
  const question = screen.getByRole("alertdialog");
  await userEvent.click(within(question).getByRole("button", { name: "Keep choosing" }));
  expect(box("b")).toBeChecked();
  await click("Cancel");
  await click("Discard choices");
  expect(screen.queryByRole("dialog")).toBeNull();
  give({ repos: THREE });
  await click("Add from GitHub");
  await screen.findByRole("checkbox", { name: "b" });
  await click("Cancel");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("fills empty tags without a change to the choices", async () => {
  const untagged = [
    { repo: "x", tags: ["SVG"] },
    { repo: "y", tags: ["Go"] },
  ];
  give({ repos: THREE, untagged });
  await open();
  await userEvent.click(await screen.findByRole("checkbox", { name: "b" }));
  expect(screen.getByText(/^2 projects in your list have no tags/)).toBeInTheDocument();
  actions.fillEmptyTags.mockResolvedValueOnce({ ok: false, kind: "server", message: "x" });
  await click("Fill empty tags");
  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't add the tags");
  await act(() => click("Try again"));
  expect(actions.fillEmptyTags).toHaveBeenLastCalledWith({ projects: untagged });
  expect(await screen.findByText("Tags added to 1 project.")).toBeInTheDocument();
  expect(box("b")).toBeChecked();
});
