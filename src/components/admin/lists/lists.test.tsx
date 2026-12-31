import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Wrench } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/lib/admin-error";
import { Ask } from "../kit/Ask";
import { Toasts } from "../kit/Toasts";
import { errorsOf, inputOf, valuesOf, type Field } from "./fields";
import { ListPage } from "./ListPage";

const { refresh, restore } = vi.hoisted(() => ({ refresh: vi.fn(), restore: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
  usePathname: () => "/admin/skills",
}));
vi.mock("@/app/admin/actions", () => ({ restoreDeleted: restore }));

type Thing = { id: number; order: number; name: string; icon: string; group: string };
const ok: ActionResult = { ok: true };
const things: Thing[] = [
  { id: 1, order: 0, name: "React", icon: "/a.svg", group: "Web" },
  { id: 2, order: 4, name: "Rails", icon: "/b.svg", group: "Server" },
];
const fields: Field[] = [
  { name: "name", label: "Name", type: "text", need: "Enter a name.", max: 10 },
  { name: "group", label: "Group", type: "text" },
  { name: "icon", label: "Icon", type: "icon", need: "Add an icon.", show: (v) => <b>{v.icon}</b> },
];
const actions = {
  create: vi.fn(async (): Promise<ActionResult> => ok),
  update: vi.fn(async (): Promise<ActionResult> => ok),
  remove: vi.fn(async (): Promise<ActionResult> => ({ ok: true, undo: "sealed" })),
  reorder: vi.fn(async (): Promise<ActionResult> => ok),
};

const page = (rows: Thing[], hidden = false) => (
  <>
    <ListPage
      title="Skills"
      text="Your tools."
      icon={Wrench}
      one="skill"
      counted={["skill", "skills"]}
      hidden={hidden}
      rows={rows}
      name="name"
      list="rows2"
      card={(thing, { hand }) => (
        <>
          {thing.name}
          {hand}
        </>
      )}
      fields={fields}
      actions={actions}
    />
    <Ask />
    <Toasts />
  </>
);

/** Stands in for the upload: the test decides when and how it ends. */
class Upload {
  static last: Upload;
  upload: { onprogress?: (e: { loaded: number; total: number }) => void } = {};
  status = 0;
  response: unknown = null;
  onload?: () => void;
  aborted = false;
  constructor() {
    Upload.last = this;
  }
  open() {}
  send() {}
  abort() {
    this.aborted = true;
  }
  end(status: number, response: unknown) {
    this.status = status;
    this.response = response;
    act(() => this.onload!());
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("XMLHttpRequest", Upload);
});
afterEach(cleanup);

const dialog = () => screen.getByRole("dialog");
const click = (name: string, box: HTMLElement = document.body) =>
  userEvent.click(within(box).getByRole("button", { name }));
const choose = (type = "image/png", size = 10) =>
  userEvent.upload(
    screen.getByTestId("icon-file"),
    new File([new Uint8Array(size)], "icon", { type }),
    { applyAccept: false },
  );

describe("the values of a record", () => {
  const all: Field[] = [
    { name: "title", label: "Title", type: "text", need: "Enter a title." },
    { name: "place", label: "Place", type: "text" },
    { name: "points", label: "Points", type: "area", rows: 3, lines: true },
    { name: "current", label: "Current", type: "check" },
    { name: "active", label: "Active", type: "check", on: true },
    { name: "level", label: "Level", type: "select", options: [["", "None"]] },
  ];

  it("go into the dialog and come back as they were", () => {
    const row = {
      id: 3,
      order: 7,
      title: "A",
      place: null,
      points: ["one", "two"],
      current: true,
      active: false,
      level: null,
    };
    expect({ id: 3, ...inputOf(all, valuesOf(all, row, row.order)) }).toEqual(row);
  });

  it("start empty for a new record, trimmed and without empty lines", () => {
    const values = valuesOf(all, undefined, 5);
    expect(values).toMatchObject({ title: "", current: false, active: true, order: "5" });
    expect(inputOf(all, { ...values, title: " A ", points: " one \n\n two" })).toMatchObject({
      title: "A",
      points: ["one", "two"],
      place: null,
      order: 5,
    });
  });

  it("takes full links only, and mailto where the list allows it", () => {
    const link = (mail: boolean, url: string) =>
      errorsOf([{ name: "url", label: "Link", type: "url", need: "Enter a full link.", mail }], {
        url,
        order: "0",
      }).url;
    expect(link(false, "https://github.com/nixrajput")).toBeUndefined();
    for (const bad of ["", "github.com", "javascript:alert(1)", "mailto:a@example.test"])
      expect(link(false, bad)).toBe("Enter a full link.");
    expect(link(true, "mailto:a@example.test")).toBeUndefined();
  });

  it("wants a whole number as the order", () => {
    for (const order of ["", "-1", "1.5", "x", "12345678"])
      expect(errorsOf([], { order }).order).toBeDefined();
    expect(errorsOf([], { order: "12" })).toEqual({});
  });
});

describe("a list", () => {
  it("empty: says what will appear, and has one button", async () => {
    render(page([]));
    expect(screen.getByRole("heading", { name: "No skills yet" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add skill" })).toHaveLength(1);
    await click("Add skill");
    expect(within(dialog()).getByLabelText("Order")).toHaveValue("0");
  });

  it("says that the section is hidden", () => {
    render(page(things, true));
    expect(screen.getByText(/, section hidden/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show it in Settings" })).toHaveAttribute(
      "href",
      "/admin/settings",
    );
  });

  it("add: the first field has the focus, and the new record goes to the end", async () => {
    render(page(things));
    await click("Add skill");
    expect(within(dialog()).getByLabelText("Name")).toHaveFocus();
    await userEvent.type(within(dialog()).getByLabelText("Name"), " Go ");
    await choose();
    Upload.last.end(201, { url: "https://blob.test/go.webp" });
    await click("Add skill", dialog());
    expect(actions.create).toHaveBeenCalledExactlyOnceWith({
      name: "Go",
      group: null,
      icon: "https://blob.test/go.webp",
      order: 5,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Skill added")).toBeInTheDocument();
  });

  it("change: sends only what he changed, and the focus goes back", async () => {
    render(page(things));
    await click("Edit Rails");
    expect(within(dialog()).getByRole("heading", { name: "Edit skill" })).toHaveFocus();
    await userEvent.type(within(dialog()).getByLabelText("Name"), " 8");
    await click("Save changes", dialog());
    expect(actions.update).toHaveBeenCalledExactlyOnceWith(2, {
      name: "Rails 8",
    });
    expect(screen.getByText("Changes saved")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Rails" })).toHaveFocus();
  });

  it("error at a field: says what to enter, has the focus, and sends nothing", async () => {
    render(page(things));
    await click("Add skill");
    await click("Add skill", dialog());
    const name = within(dialog()).getByLabelText("Name");
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription("Enter a name.");
    expect(name).toBeInvalid();
    expect(screen.getByText("Add an icon.")).toBeInTheDocument();
    await userEvent.type(name, "Twelve chars");
    expect(name).toBeValid();
    await click("Add skill", dialog());
    expect(name).toHaveAccessibleDescription("Shorten it by 2 characters.");
    expect(actions.create).not.toHaveBeenCalled();
  });

  it.each([
    ["offline", () => Promise.reject(new TypeError("Failed to fetch")), "You are offline."],
    ["signed-out", async () => fail("signed-out"), "You are signed out."],
    ["gone", async () => fail("gone"), "The message."],
    ["invalid", async () => fail("invalid"), "The message."],
    ["server", async () => fail("server"), "Your changes are still here. Try again."],
  ])("not saved (%s): the text stays, and the same save can work", async (kind, save, words) => {
    actions.update.mockImplementationOnce(save);
    render(page(things));
    await click("Edit React");
    await userEvent.type(within(dialog()).getByLabelText("Name"), "!");
    await click("Save changes", dialog());
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't save this skill");
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(within(dialog()).getByLabelText("Name")).toHaveValue("React!");
    expect(refresh).toHaveBeenCalledTimes(kind === "gone" ? 1 : 0);
    expect(!!screen.queryByRole("link", { name: "Login with GitHub" })).toBe(kind === "signed-out");
    await click("Save changes", dialog());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closing asks only when something changed, and Keep editing keeps the text", async () => {
    render(page(things));
    await click("Edit React");
    await click("Cancel", dialog());
    expect(screen.queryByRole("dialog")).toBeNull();
    await click("Edit React");
    await userEvent.type(within(dialog()).getByLabelText("Name"), "!");
    await click("Close", dialog());
    await click("Keep editing", screen.getByRole("alertdialog"));
    expect(within(dialog()).getByLabelText("Name")).toHaveValue("React!");
    await click("Close", dialog());
    await click("Discard changes", screen.getByRole("alertdialog"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(actions.update).not.toHaveBeenCalled();
  });

  it("while it saves, it is sent once and cannot be closed", async () => {
    let answer!: (result: ActionResult) => void;
    actions.update.mockImplementationOnce(() => new Promise((done) => (answer = done)));
    render(page(things));
    await click("Edit React");
    await userEvent.type(within(dialog()).getByLabelText("Name"), "!");
    await click("Save changes", dialog());
    await click("Saving", dialog());
    await click("Cancel", dialog());
    expect(dialog()).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(actions.update).toHaveBeenCalledOnce();
    await act(async () => answer(ok));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("delete: asks, then offers Undo", async () => {
    render(page(things));
    await click("Delete React");
    await click("Keep it", screen.getByRole("alertdialog"));
    expect(actions.remove).not.toHaveBeenCalled();
    await click("Delete React");
    await click("Delete", screen.getByRole("alertdialog"));
    expect(actions.remove).toHaveBeenCalledExactlyOnceWith(1);
    await click("Undo");
    expect(restore).toHaveBeenCalledExactlyOnceWith("sealed");
  });

  it("two deletes: each has its name and its own Undo", async () => {
    actions.remove.mockResolvedValueOnce({ ok: true, undo: "sealed 1" });
    render(page(things));
    for (const name of ["React", "Rails"]) {
      await click(`Delete ${name}`);
      await click("Delete", screen.getByRole("alertdialog"));
    }
    const first = screen.getByText('Deleted "React"').parentElement!;
    expect(screen.getByText('Deleted "Rails"')).toBeInTheDocument();
    await click("Undo", first);
    expect(restore).toHaveBeenCalledExactlyOnceWith("sealed 1");
  });

  it("an optional field that he empties is sent as empty", async () => {
    render(page(things));
    await click("Edit React");
    await userEvent.clear(within(dialog()).getByLabelText("Group"));
    await click("Save changes", dialog());
    expect(actions.update).toHaveBeenCalledExactlyOnceWith(1, { group: null });
  });

  it("delete in the dialog: Keep it keeps the typed text", async () => {
    render(page(things));
    await click("Edit React");
    await userEvent.type(within(dialog()).getByLabelText("Name"), "!");
    await click("Delete", dialog());
    await click("Keep it", screen.getByRole("alertdialog"));
    expect(within(dialog()).getByLabelText("Name")).toHaveValue("React!");
  });

  it("delete in the dialog: the typed text does not come back", async () => {
    const view = render(page(things));
    await click("Edit React");
    await userEvent.type(within(dialog()).getByLabelText("Name"), "!");
    await click("Delete", dialog());
    await click("Delete", screen.getByRole("alertdialog"));
    view.unmount();
    // "Undo" brought the record back.
    render(page(things));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a dialog that opens again waits for the save of the one before", async () => {
    let answer!: (result: ActionResult) => void;
    actions.update.mockImplementationOnce(() => new Promise((done) => (answer = done)));
    const view = render(page(things));
    await click("Edit React");
    await userEvent.type(within(dialog()).getByLabelText("Name"), "!");
    await click("Save changes", dialog());
    view.unmount();
    render(page(things));
    expect(within(dialog()).getByLabelText("Name")).toHaveValue("React!");
    await click("Saving", dialog());
    expect(actions.update).toHaveBeenCalledOnce();
    await act(async () => answer({ ok: false, kind: "server", message: "x" }));
    expect(dialog()).toHaveTextContent("We couldn't save this skill");
    expect(document.querySelector(".toast.failed")).toBeNull();
    await click("Save changes", dialog());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(actions.update).toHaveBeenCalledTimes(2);
  });

  it("the focus goes to the heading when the card is gone", async () => {
    const { rerender } = render(page(things));
    await click("Delete React");
    await click("Delete", screen.getByRole("alertdialog"));
    rerender(page(things.slice(1)));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Skills" })).toHaveFocus());
  });

  it("move: sends the new places, and a dialog opened after it knows its new place", async () => {
    render(page(things));
    await click("Move React");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(actions.reorder).toHaveBeenCalledExactlyOnceWith({
      items: [
        { id: 2, order: 0 },
        { id: 1, order: 4 },
      ],
    });
    // Before the page comes back with the new numbers. A save must not take the old place back.
    await click("Edit React");
    expect(within(dialog()).getByLabelText("Order")).toHaveValue("4");
  });
});

describe("an icon", () => {
  it("that is uploading: the save waits, and the old icon stays until the new one is there", async () => {
    render(page(things));
    await click("Edit React");
    await choose();
    act(() => Upload.last.upload.onprogress!({ loaded: 4, total: 10 }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    await click("Save changes", dialog());
    expect(screen.getByRole("alert")).toHaveTextContent("The icon is still uploading.");
    expect(actions.update).not.toHaveBeenCalled();
    Upload.last.end(201, { url: "https://blob.test/new.webp" });
    expect(screen.getByText("https://blob.test/new.webp")).toBeInTheDocument();
    await click("Save changes", dialog());
    expect(actions.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ icon: "https://blob.test/new.webp" }),
    );
  });

  it("that is uploading: closing asks, and then stops the upload", async () => {
    render(page(things));
    await click("Edit React");
    await choose();
    await click("Cancel", dialog());
    await click("Discard changes", screen.getByRole("alertdialog"));
    expect(Upload.last.aborted).toBe(true);
  });

  it.each([
    [0, null, "You are offline."],
    [400, { error: "Choose an SVG up to 50 KB." }, "Choose an SVG up to 50 KB."],
    [401, { error: "Unauthorized" }, "You are signed out."],
    [413, null, "Choose a picture under 4 MB."],
    [500, null, "We couldn't upload this file."],
  ])("that did not arrive (%s): says why, and the old one stays", async (status, answer, words) => {
    render(page(things));
    await click("Edit React");
    await choose();
    Upload.last.end(status, answer);
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(screen.getByText("/a.svg")).toBeInTheDocument();
  });

  it("of another type or too large is not sent", async () => {
    render(page(things));
    await click("Edit React");
    await choose("application/pdf");
    expect(screen.getByRole("alert")).toHaveTextContent("Choose an SVG, PNG, JPG");
    await choose("image/png", 4 * 1024 * 1024);
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a picture under 4 MB.");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

function fail(kind: "signed-out" | "gone" | "invalid" | "server"): ActionResult {
  return { ok: false, kind, message: "The message." };
}
