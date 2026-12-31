import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Ask, ask, type Question } from "../kit/Ask";
import { Note, PageNote } from "../kit/Note";
import { SaveBar } from "../kit/SaveBar";
import { toast, toastFailure, Toasts } from "../kit/Toasts";
import { mayLeave, useDirtyForm } from "../useDirtyForm";
import type { ActionResult } from "@/lib/admin-error";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/skills",
}));

const fail = (kind: "signed-out" | "gone" | "invalid" | "server", message: string) =>
  ({ ok: false, kind, message }) as const;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("toasts", () => {
  beforeEach(() => vi.useFakeTimers());
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it("Undo stands 10 s, a message without Undo 4 s, and the time waits under the mouse and with the focus", () => {
    render(<Toasts />);
    act(() => toast("Saved"));
    wait(3900);
    expect(screen.getByText("Saved")).toBeInTheDocument();
    wait(200);
    expect(screen.queryByText("Saved")).toBeNull();

    const undo = vi.fn();
    act(() => toast("Deleted", undo));
    wait(9900);
    expect(screen.getByText("Deleted")).toBeInTheDocument();
    wait(200);
    expect(screen.queryByText("Deleted")).toBeNull();

    act(() => toast("Deleted", undo));
    fireEvent.pointerEnter(screen.getByText("Deleted").parentElement!);
    wait(30_000);
    expect(screen.getByText("Deleted")).toBeInTheDocument();
    fireEvent.pointerLeave(screen.getByText("Deleted").parentElement!);
    act(() => screen.getByRole("button", { name: "Undo" }).focus());
    wait(30_000);
    expect(screen.getByText("Deleted")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledOnce();
    expect(screen.queryByText("Deleted")).toBeNull();
  });

  it("a message about its own thing stays beside later ones, any other gives way", () => {
    render(<Toasts />);
    const shown = () => [...document.querySelectorAll(".toast > span")].map((el) => el.textContent);
    const first = vi.fn();
    act(() => toast("Order saved", vi.fn()));
    act(() => toast("First deleted", first, "row 1"));
    expect(shown()).toEqual(["First deleted"]);
    wait(5000);
    act(() => toast("Second deleted", vi.fn(), "row 2"));
    act(() => toast("Changes saved"));
    act(() => toast("Section hidden", vi.fn()));
    expect(shown()).toEqual(["First deleted", "Second deleted", "Section hidden"]);
    expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(3);
    // Each has its own ten seconds.
    wait(5100);
    expect(shown()).toEqual(["Second deleted", "Section hidden"]);
    act(() => toast("Second is back", undefined, "row 2"));
    expect(shown()).toEqual(["Second is back"]);
    expect(first).not.toHaveBeenCalled();
  });

  it("a failure stands 10 s, also beside later messages, and has no check mark", () => {
    render(<Toasts />);
    act(() => toastFailure("We couldn't save it."));
    act(() => toast("Order saved"));
    wait(9900);
    const message = screen.getByText("We couldn't save it.").parentElement!;
    expect(message.querySelector(".lucide-circle-alert")).not.toBeNull();
    expect(message.querySelector(".lucide-circle-check")).toBeNull();
    wait(200);
    expect(screen.queryByText("We couldn't save it.")).toBeNull();
  });
});

function Dirty({
  save,
  id = "one",
  saved = "Nikhil",
}: {
  save: () => Promise<ActionResult>;
  id?: string;
  saved?: string;
}) {
  const [base, setBase] = useState(saved);
  const [name, setName] = useState(saved);
  const { attach, ready, ...form } = useDirtyForm({
    what: "your profile",
    id,
    now: { name },
    base: { name: base },
    restore: (typed) => setName(typed.name ?? base),
    save,
    moved: (sent) => setBase(sent.name),
    discard: () => setName(base),
  });
  return (
    <>
      <form ref={attach} inert={!ready}>
        <input
          name="name"
          aria-label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </form>
      <SaveBar form={form} />
      <Ask />
    </>
  );
}

describe("the save bar", () => {
  it("the save bar is not on the page until something changed", async () => {
    const save = vi.fn().mockResolvedValue({ ok: true });
    render(<Dirty save={save} />);
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Name"), "!");
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    await userEvent.type(screen.getByLabelText("Name"), "{backspace}");
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Name"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^Saved at .* IST$/);
  });

  it("Discard puts the text back and takes the bar away", async () => {
    render(<Dirty save={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Name"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Nikhil");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each([
    ["offline", () => Promise.reject(new TypeError("Failed to fetch")), "You are offline."],
    ["gone", async () => fail("gone", "This entry no longer exists."), "no longer exists."],
    ["invalid", async () => fail("invalid", "Use up to 40 characters."), "Use up to 40"],
    ["server", async () => fail("server", "Something went wrong. Try again."), "We couldn't save"],
    ["signed-out", async () => fail("signed-out", "x"), "You are signed out."],
  ])("a failed save (%s) keeps the text and says why", async (_, save, words) => {
    render(<Dirty save={save as () => Promise<ActionResult>} />);
    await userEvent.type(screen.getByLabelText("Name"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByRole("status")).toHaveTextContent(words);
    expect(screen.getByLabelText("Name")).toHaveValue("Nikhil!");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("leaving a changed form asks first", async () => {
    render(
      <>
        <Dirty save={vi.fn()} />
        <a href="/admin/faqs">FAQs</a>
      </>,
    );
    await userEvent.type(screen.getByLabelText("Name"), "!");
    const moved = fireEvent.click(screen.getByRole("link", { name: "FAQs" }));
    expect(moved).toBe(false);
    await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    const stay = screen.getByRole("button", { name: "Keep editing" });
    await waitFor(() => expect(stay).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("unsaved text", () => {
  const name = () => screen.getByLabelText("Name");
  const answer = () => {
    let end!: (result: ActionResult) => void;
    const save = vi.fn(() => new Promise<ActionResult>((resolve) => (end = resolve)));
    return { save, end: (result: ActionResult) => act(async () => end(result)) };
  };

  it("comes back with its form, and never in the form of another record", async () => {
    const first = render(<Dirty save={vi.fn()} />);
    await userEvent.type(name(), "!");
    first.unmount();

    const other = render(<Dirty save={vi.fn()} id="two" saved="Grace" />);
    expect(name()).toHaveValue("Grace");
    expect(screen.queryByRole("status")).toBeNull();
    other.unmount();

    const again = render(<Dirty save={vi.fn()} />);
    expect(name()).toHaveValue("Nikhil!");
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    again.unmount();
    render(<Dirty save={vi.fn()} />);
    expect(name()).toHaveValue("Nikhil");
  });

  it("is gone when a save ends after the form went away", async () => {
    const { save, end } = answer();
    const view = render(<Dirty save={save} />);
    await userEvent.type(name(), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    view.unmount();
    expect(sessionStorage).toHaveLength(1);
    await end({ ok: true });
    expect(sessionStorage).toHaveLength(0);
  });

  it("typed while it saves stays when the form goes away", async () => {
    const { save, end } = answer();
    const view = render(<Dirty save={save} />);
    await userEvent.type(name(), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await userEvent.type(name(), "?");
    view.unmount();
    await end({ ok: true });
    render(<Dirty save={vi.fn()} saved="Nikhil!" />);
    expect(name()).toHaveValue("Nikhil!?");
  });

  it("a form that opens again waits for the save of the one before", async () => {
    const { save, end } = answer();
    const view = render(<Dirty save={save} />);
    const form = () => document.querySelector("form")!;
    await userEvent.type(name(), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    view.unmount();
    const again = render(<Dirty save={save} />);
    expect(form()).toHaveAttribute("inert");
    expect(screen.getByRole("status")).toHaveTextContent("Saving");
    await end(fail("server", "x"));
    expect(form()).not.toHaveAttribute("inert");
    expect(screen.getByRole("status")).toHaveTextContent("We couldn't save your profile.");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    again.unmount();
    render(<Dirty save={save} />);
    await end({ ok: true });
    expect(screen.getByRole("status")).toHaveTextContent("Saved at");
    expect(save).toHaveBeenCalledTimes(2);
    expect(sessionStorage).toHaveLength(0);
    // "Nikhil" is now a change.
    await userEvent.type(name(), "{backspace}");
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(name()).toHaveValue("Nikhil!");
  });

  it("leaving waits for a save that runs, and asks only when it failed", async () => {
    const { save, end } = answer();
    render(<Dirty save={save} />);
    await userEvent.type(name(), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    let left = mayLeave();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await end(fail("server", "x"));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Leave without saving?");
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(await left).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    left = mayLeave();
    await end({ ok: true });
    expect(await left).toBe(true);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("a question", () => {
  it("gives the focus back to the button that asked, also in Safari", async () => {
    const question = {
      title: "Sure?",
      text: "",
      acts: [{ key: "no", label: "No", look: "danger" }],
    };
    render(
      <main tabIndex={-1}>
        <button type="button" onClick={() => void ask(question as Question)}>
          Delete
        </button>
        <Ask />
      </main>,
    );
    screen.getByRole("main").focus();
    // The click alone does not focus the button, as in Safari.
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: "No" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete" })).toHaveFocus());
  });

  it("Enter in a field does not move the focus to the submit button", () => {
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <input aria-label="Name" />
        <button type="submit">Save</button>
        <Ask />
      </form>,
    );
    screen.getByLabelText("Name").focus();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });
});

describe("the page note", () => {
  it("is announced, and Try again takes it away", async () => {
    const again = vi.fn();
    render(<PageNote />);
    const { pageNote } = await import("../kit/Note");
    act(() => pageNote({ title: "We couldn't save the order", text: "Try.", again }));
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't save the order");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(again).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a warning is not an alert", () => {
    render(<Note tone="warn" text="This section is hidden." />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
