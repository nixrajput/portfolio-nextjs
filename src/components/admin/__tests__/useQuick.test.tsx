import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Ask } from "../kit/Ask";
import { PageNote } from "../kit/Note";
import { Toasts } from "../kit/Toasts";
import { useQuick } from "../useQuick";
import type { ActionResult } from "@/lib/admin-error";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/admin/projects",
}));

afterEach(cleanup);

function Switch({
  save,
  undo,
  done = "Now a top pick",
}: {
  done?: string;
  save: () => Promise<ActionResult | void>;
  undo?: () => Promise<ActionResult | void>;
}) {
  const [on, setOn] = useState(false);
  const quick = useQuick();
  const change = {
    apply: () => setOn(true),
    back: () => setOn(false),
    save,
    undo,
    done,
    sorry: "We couldn't change siphon",
  };
  return (
    <>
      <PageNote />
      <button role="switch" aria-checked={on} onClick={() => void quick(change)}>
        Top pick
      </button>
      <Toasts />
      <Ask />
    </>
  );
}

const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const flip = () => userEvent.click(screen.getByRole("switch"));
const state = () => screen.getByRole("switch").getAttribute("aria-checked");

describe("useQuick", () => {
  it("a refused change goes back and shows a note with Try again", async () => {
    const save = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, kind: "server", message: "Something went wrong." })
      .mockResolvedValueOnce({ ok: true });
    render(<Switch save={save} />);
    await flip();
    expect(state()).toBe("false");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We couldn't change siphonEverything is as it was before.",
    );
    await click("Try again");
    expect(state()).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Now a top pick")).toBeInTheDocument();
  });

  it("shows the change at once, and Undo takes it back on the server too", async () => {
    let answer!: (result: ActionResult) => void;
    const save = () => new Promise<ActionResult>((resolve) => (answer = resolve));
    const undo = vi.fn().mockResolvedValue({ ok: true });
    render(<Switch save={save} undo={undo} done="Saved for good" />);
    await flip();
    expect(state()).toBe("true");
    expect(screen.queryByText("Saved for good")).toBeNull();
    await act(async () => answer({ ok: true }));
    await click("Undo");
    expect(undo).toHaveBeenCalledOnce();
    expect(state()).toBe("false");
  });

  it("offline: the change goes back and the note says so", async () => {
    render(<Switch save={() => Promise.reject(new TypeError("Failed to fetch"))} />);
    await flip();
    expect(state()).toBe("false");
    expect(screen.getByRole("alert")).toHaveTextContent("You are offline.");
  });

  it("a record that is gone: the list is read again, and there is nothing to try", async () => {
    render(<Switch save={async () => ({ ok: false, kind: "gone", message: "x" })} />);
    await flip();
    expect(screen.getByRole("alert")).toHaveTextContent("This entry no longer exists.");
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("a refused rule shows its message", async () => {
    render(<Switch save={async () => ({ ok: false, kind: "invalid", message: "Use less." })} />);
    await flip();
    expect(screen.getByRole("alert")).toHaveTextContent("Use less.");
  });

  it("signed out: it asks to log in, then offers to try again", async () => {
    render(<Switch save={async () => ({ ok: false, kind: "signed-out", message: "x" })} />);
    await flip();
    expect(state()).toBe("false");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("You are signed out");
    expect(screen.getByRole("link", { name: "Login with GitHub" })).toHaveAttribute(
      "target",
      "_blank",
    );
    await click("Not now");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
