import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { setSectionVisibility } from "@/app/admin/actions";
import type { ActionResult } from "@/lib/admin-error";
import type { PreviewDraft } from "@/lib/preview";
import { sectionVisibilitySchema } from "@/lib/schemas";
import { Ask } from "../kit/Ask";
import { PageNote } from "../kit/Note";
import { Toasts } from "../kit/Toasts";
import { SectionSwitches } from "./SectionSwitches";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/settings",
}));
vi.mock("@/app/admin/actions", () => ({ setSectionVisibility: vi.fn() }));
let draft: PreviewDraft;
vi.mock("@/components/real/SiteFrame", () => ({
  SiteFrame: (props: { draft: PreviewDraft }) => {
    draft = props.draft;
    return null;
  },
}));
const save = vi.mocked(setSectionVisibility);

afterEach(() => {
  cleanup();
  save.mockReset();
});

const open = (empty: string[] = []) =>
  render(
    <>
      <PageNote />
      <SectionSwitches saved={{ faq: false }} empty={empty} />
      <Toasts />
      <Ask />
    </>,
  );
const sw = (name: string) => screen.getByRole("switch", { name: new RegExp(`^${name} section`) });

it("a switch flips at once, before the server answers, and a second click waits", async () => {
  let answer!: (result: ActionResult) => void;
  save.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  open();
  expect(screen.getByText(/sections visible, 1 hidden/)).toHaveTextContent("8sections");
  await userEvent.click(sw("Skills"));
  await userEvent.click(sw("Skills"));
  expect(sw("Skills")).not.toBeChecked();
  expect(sw("Skills")).toHaveTextContent("Saving");
  expect(save).toHaveBeenCalledExactlyOnceWith({ skills: false });
  // The frame shows the section that changed.
  expect(draft).toMatchObject({
    at: "skills",
    visible: { skills: false, faq: false, about: true },
  });
  await act(async () => answer({ ok: true }));
  expect(sw("Skills")).toHaveTextContent("Hidden");
  expect(screen.getByText("Section hidden")).toBeInTheDocument();
});

it.each([
  [{ ok: false, kind: "server", message: "x" } as const, "We couldn't save this."],
  [new TypeError("Failed to fetch"), "You are offline."],
])("a failed switch goes back and says so in its row", async (answer, text) => {
  if (answer instanceof Error) save.mockRejectedValue(answer);
  else save.mockResolvedValue(answer);
  open();
  await userEvent.click(sw("FAQ"));
  expect(sw("FAQ")).not.toBeChecked();
  expect(draft.visible!.faq).toBe(false);
  expect(screen.getByRole("alert").closest("li")).toBe(sw("FAQ").closest("li"));
  expect(screen.getByRole("alert")).toHaveTextContent(`${text} The switch is back where it was.`);
  save.mockResolvedValue({ ok: true });
  await userEvent.click(sw("FAQ"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(sw("FAQ")).toBeChecked();
});

it("the server knows the section of every switch", async () => {
  save.mockResolvedValue({ ok: true });
  open();
  const all = screen.getAllByRole("switch");
  for (const one of all) await userEvent.click(one);
  expect(save).toHaveBeenCalledTimes(all.length);
  for (const [map] of save.mock.calls)
    expect(sectionVisibilitySchema.safeParse(map).success, JSON.stringify(map)).toBe(true);
});

it("Undo switches back on the server too", async () => {
  save.mockResolvedValue({ ok: true });
  open();
  await userEvent.click(sw("About"));
  await userEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(save.mock.calls).toEqual([[{ about: false }], [{ about: true }]]);
  expect(sw("About")).toBeChecked();
});

it("the frame goes to the row under the mouse or with the focus", () => {
  open();
  fireEvent.pointerEnter(sw("Contact").closest("li")!);
  expect(draft.at).toBe("contact");
  fireEvent.focus(sw("Projects"));
  expect(draft.at).toBe("projects");
});

it("a section that is on and empty says what to do, one that is off does not", async () => {
  open(["skills", "faq"]);
  expect(screen.getAllByText(/not on your site yet/)).toHaveLength(1);
  expect(screen.getByRole("link", { name: "Add a skill" })).toHaveAttribute(
    "href",
    "/admin/skills",
  );
});
