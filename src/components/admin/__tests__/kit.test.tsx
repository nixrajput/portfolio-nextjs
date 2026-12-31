import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActionForm } from "../ActionForm";
import { Flood, Waiting } from "../Flood";
import { Ask } from "../kit/Ask";
import { Note, PageNote } from "../kit/Note";
import { SaveBar } from "../kit/SaveBar";
import { toast, Toasts } from "../kit/Toasts";
import { SubmitButton } from "../SubmitButton";
import { useDirtyForm } from "../useDirtyForm";
import { WELCOME_COOKIE } from "../welcome";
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
});

function Dirty({ save }: { save: () => Promise<ActionResult> }) {
  const { attach, ...form } = useDirtyForm({ what: "your profile", save });
  return (
    <>
      <form ref={attach}>
        <input name="name" aria-label="Name" defaultValue="Nikhil" />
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
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Leave without saving?");
    const stay = screen.getByRole("button", { name: "Keep editing" });
    await waitFor(() => expect(stay).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

function Form({ action }: { action: () => Promise<ActionResult> }) {
  return (
    <>
      <ActionForm action={action} what="this skill">
        <input name="name" aria-label="Name" defaultValue="React" />
        <SubmitButton>Save changes</SubmitButton>
      </ActionForm>
      <Toasts />
    </>
  );
}

async function typeAndSave(action: () => Promise<ActionResult>) {
  render(<Form action={action} />);
  await userEvent.type(screen.getByLabelText("Name"), ".js");
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
}

// One test for each kind of failure. A failed save never empties the form.
describe("a form with a server action", () => {
  const kept = () => {
    expect(screen.getByLabelText("Name")).toHaveValue("React.js");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  };

  it("signed out while saving: the text stays, and a login in a new tab lets the same save succeed", async () => {
    const action = vi
      .fn()
      .mockResolvedValueOnce(fail("signed-out", "You are signed out."))
      .mockResolvedValueOnce({ ok: true });
    await typeAndSave(action);
    expect(screen.getByRole("alert")).toHaveTextContent("You are signed out.");
    const login = screen.getByRole("link", { name: "Login with GitHub" });
    expect(login).toHaveAttribute("target", "_blank");
    kept();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Changes saved")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("offline while saving: the text stays, and the note says You are offline", async () => {
    await typeAndSave(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(screen.getByRole("alert")).toHaveTextContent("You are offline.");
    kept();
  });

  it("a record that is gone: the note says This entry no longer exists., and the text stays", async () => {
    await typeAndSave(async () => fail("gone", "This entry no longer exists."));
    expect(screen.getByRole("alert")).toHaveTextContent("This entry no longer exists.");
    kept();
  });

  it("a rule that the server refuses shows its message", async () => {
    await typeAndSave(async () => fail("invalid", "Use up to 40 characters."));
    expect(screen.getByRole("alert")).toHaveTextContent("Use up to 40 characters.");
    kept();
  });

  it("an error of the server gives the plain message", async () => {
    await typeAndSave(async () => fail("server", "Something went wrong. Try again."));
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    kept();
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

describe("the liquid after the login", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(performance, "now").mockReturnValue(0);
  });
  afterEach(() => vi.restoreAllMocks());
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const liquid = () => document.querySelector(".flood");
  const page = (loading: boolean, key: string) => (
    <>
      {loading ? <Waiting /> : null}
      <Flood key={key} />
    </>
  );

  it("shows only on the first load after the login, if it takes longer than 400 ms", async () => {
    // Not after a login: no liquid, however long it takes.
    const view = render(page(true, "a"));
    await wait(1000);
    expect(liquid()).toBeNull();

    document.cookie = `${WELCOME_COOKIE}=1`;
    view.rerender(page(true, "b"));
    await wait(390);
    expect(liquid()).toBeNull();
    await wait(20);
    expect(liquid()).not.toBeNull();
    view.rerender(page(false, "b"));
    await wait(1100);
    expect(liquid()).toBeNull();
    expect(document.cookie).not.toContain(WELCOME_COOKIE);
  });

  it("stays away when the page comes sooner", async () => {
    document.cookie = `${WELCOME_COOKIE}=1`;
    const view = render(page(true, "c"));
    await wait(200);
    view.rerender(page(false, "c"));
    await wait(1000);
    expect(liquid()).toBeNull();
  });
});
