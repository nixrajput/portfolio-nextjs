import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { createTagline } from "@/app/admin/actions";
import type { PreviewDraft } from "@/lib/preview";
import { TaglineList, type TaglineRow } from "./TaglineList";

vi.mock("next/font/local", () => ({ default: () => ({ variable: "font-say" }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/taglines",
}));
vi.mock("@/app/admin/actions", () => ({
  createTagline: vi.fn().mockResolvedValue({ ok: true }),
  updateTagline: vi.fn(),
  deleteTagline: vi.fn(),
  reorderTaglines: vi.fn(),
}));
let draft: PreviewDraft | undefined;
vi.mock("@/components/real/SiteFrame", () => ({
  SiteFrame: (props: { draft: PreviewDraft }) => {
    draft = props.draft;
    return null;
  },
}));

afterEach(() => {
  cleanup();
  draft = undefined;
});

const row = (id: string, active: boolean, order: number): TaglineRow => ({
  id,
  text: `Words ${id}`,
  active,
  order,
});

it("the frame shows the first active tagline in section 2", () => {
  render(<TaglineList rows={[row("a", false, 0), row("b", true, 1), row("c", true, 2)]} />);
  expect(draft).toMatchObject({ tagline: "Words b", at: "drop" });
  expect(screen.getByText("Not active")).toBeInTheDocument();
  expect(screen.getByText(/taglines, 2 active/)).toBeInTheDocument();
});

it("without an active tagline there is no frame, and a note says why", () => {
  render(<TaglineList rows={[row("a", false, 0)]} />);
  expect(draft).toBeUndefined();
  expect(screen.getByText(/No tagline is active/)).toBeInTheDocument();
});

it("the dialog shows the words while they are typed, and 40 characters is the limit", async () => {
  render(<TaglineList rows={[]} />);
  await userEvent.click(screen.getByRole("button", { name: "Add tagline" }));
  const view = screen.getByRole("img", { name: "Preview of the second section" });
  expect(view).toHaveTextContent("Your tagline");
  const type = (value: string) =>
    fireEvent.change(screen.getByLabelText("Tagline"), { target: { value } });
  const save = () =>
    fireEvent.submit(screen.getByRole("dialog", { hidden: true }).querySelector("form")!);
  type("x".repeat(41));
  expect(view.textContent).toHaveLength(40);
  save();
  expect(screen.getByRole("alert")).toHaveTextContent("Shorten it by 1 character.");
  expect(createTagline).not.toHaveBeenCalled();
  type("Ship it");
  expect(view).toHaveTextContent("Ship it");
  save();
  expect(createTagline).toHaveBeenCalledExactlyOnceWith({
    text: "Ship it",
    active: true,
    order: 0,
  });
});
