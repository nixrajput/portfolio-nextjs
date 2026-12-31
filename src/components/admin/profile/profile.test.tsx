import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setProfileAvatar, updateProfile } from "@/app/admin/actions";
import type { PreviewDraft } from "@/lib/preview";
import { previewDraftSchema } from "@/lib/preview";
import { Ask } from "../kit/Ask";
import { PageNote } from "../kit/Note";
import { Toasts } from "../kit/Toasts";
import { ProfileForm } from "./ProfileForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/profile",
}));
vi.mock("@/app/admin/actions", () => ({ updateProfile: vi.fn(), setProfileAvatar: vi.fn() }));
let draft: PreviewDraft;
vi.mock("@/components/real/SiteFrame", () => ({
  SiteFrame: (props: { draft: PreviewDraft }) => {
    draft = props.draft;
    return null;
  },
}));

const OLD = "https://nixrajput.com/old.webp";
const NEW = "https://a.public.blob.vercel-storage.com/new.webp";
const saved = {
  name: "Grace Hopper",
  bio: "First.\n\nSecond.",
  roles: "Admiral\nEngineer",
  heroTagline: "",
  resumeUrl: "",
};

beforeEach(() => {
  vi.mocked(updateProfile).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(setProfileAvatar).mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = (avatarUrl: string | null = OLD) =>
  render(
    <>
      <PageNote />
      <ProfileForm saved={saved} avatarUrl={avatarUrl} />
      <Toasts />
      <Ask />
    </>,
  );
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("the form", () => {
  it("shows what is typed in the preview, at the part that has the focus", () => {
    open();
    expect(draft).toEqual({
      visible: { about: true, contact: true },
      profile: {
        name: "Grace Hopper",
        heroTagline: "",
        roles: ["Admiral", "Engineer"],
        bio: "First.\n\nSecond.",
        avatarUrl: OLD,
      },
      at: "hero",
    });
    type("Name", "Ada");
    type("Roles", "One, Two\n\n Three ");
    expect(draft.profile).toMatchObject({ name: "Ada", roles: ["One", "Two", "Three"] });
    fireEvent.focus(field("Bio"));
    expect(draft.at).toBe("about");
  });

  it("never sends a draft that would stop the preview", () => {
    open(null);
    type("Name", "n".repeat(300));
    type("Line above your name", "l".repeat(300));
    type("Bio", "b".repeat(30_000));
    type("Roles", Array(60).fill("r".repeat(300)).join("\n"));
    expect(previewDraftSchema.safeParse(draft).success).toBe(true);
    type("Name", " ");
    expect(draft.profile!.name).toBe("Your name");
  });

  it("saves only what he changed since the last save", async () => {
    open();
    type("Name", " Ada ");
    type("Line above your name", "A line");
    await click("Save changes");
    expect(updateProfile).toHaveBeenLastCalledWith({ name: "Ada", heroTagline: "A line" });
    type("Line above your name", "");
    type("Roles", "");
    await click("Save changes");
    expect(updateProfile).toHaveBeenLastCalledWith({ heroTagline: null, roles: [] });
  });

  it("Discard goes back to what was saved last, not to the start", async () => {
    open();
    type("Name", "Ada");
    await click("Save changes");
    type("Name", "Something else");
    await click("Discard");
    expect(field("Name")).toHaveValue("Ada");
    expect(draft.profile!.name).toBe("Ada");
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
  });

  it("keeps the text when the save fails", async () => {
    vi.mocked(updateProfile).mockRejectedValue(new TypeError("Failed to fetch"));
    open();
    type("Bio", "Typed");
    await click("Save changes");
    expect(screen.getByText(/You are offline. Your changes are still here./)).toBeInTheDocument();
    expect(field("Bio")).toHaveValue("Typed");
  });

  it.each([
    ["Name", " ", "Enter your name."],
    ["Name", "n".repeat(203), "Shorten it by 3 characters."],
    ["Bio", "b".repeat(20_001), "Shorten it by 1 character."],
    ["Roles", "r".repeat(201), "Use up to 200 characters for each role."],
    [
      "Link to your resume",
      "example.com/cv.pdf",
      "Enter a full link like https://example.com/resume.pdf.",
    ],
  ])("%s: an error stands at its field, and nothing is saved", async (name, value, message) => {
    open();
    type(name, value);
    await click("Save changes");
    expect(updateProfile).not.toHaveBeenCalled();
    expect(field(name)).toHaveFocus();
    expect(field(name)).toHaveAccessibleDescription(expect.stringContaining(message));
    expect(field(name)).toBeInvalid();
    type(name, name === "Link to your resume" ? "" : "Good");
    expect(field(name)).toBeValid();
  });
});

describe("the portrait", () => {
  /** What the upload answers. "null": no answer. */
  function server(...answers: { status: number; url?: string }[]) {
    const sent = vi.fn();
    vi.stubGlobal(
      "XMLHttpRequest",
      class {
        upload = {};
        status = 0;
        response: unknown;
        onload = () => {};
        onerror = () => {};
        open() {}
        send(body: FormData) {
          sent(body.get("folder"));
          const { status, url } = answers.shift()!;
          this.status = status;
          this.response = { url, error: "BLOB_READ_WRITE_TOKEN is missing" };
          queueMicrotask(() => (status ? this.onload() : this.onerror()));
        }
      },
    );
    return sent;
  }
  const pick = (file = new File(["x"], "me.png", { type: "image/png" })) =>
    act(async () => {
      fireEvent.change(screen.getByLabelText("Choose a portrait"), { target: { files: [file] } });
    });

  it("is saved at once, shows in the preview, and Save sends no portrait", async () => {
    const sent = server({ status: 201, url: NEW });
    open();
    await pick();
    expect(sent).toHaveBeenCalledWith("avatar");
    expect(setProfileAvatar).toHaveBeenCalledExactlyOnceWith(NEW);
    expect(draft).toMatchObject({ at: "about", profile: { avatarUrl: NEW } });
    expect(screen.getByText("Saved")).toBeInTheDocument();
    // It does not make the form dirty.
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    type("Name", "Ada");
    await click("Save changes");
    expect(vi.mocked(updateProfile).mock.calls[0]![0]).not.toHaveProperty("avatarUrl");
    expect(draft.profile!.avatarUrl).toBe(NEW);
  });

  it("keeps the old one when it is not saved, tells nothing internal, and tries again", async () => {
    server({ status: 400 }, { status: 0 }, { status: 201, url: NEW });
    open();
    await pick();
    expect(screen.getByText("We couldn't save your portrait. Try again.")).toBeInTheDocument();
    expect(screen.queryByText(/BLOB/)).toBeNull();
    expect(draft.profile!.avatarUrl).toBe(OLD);
    await click("Try again");
    expect(await screen.findByText(/You are offline/)).toBeInTheDocument();
    await click("Try again");
    await waitFor(() => expect(draft.profile!.avatarUrl).toBe(NEW));
  });

  it("signed out: it asks to log in and keeps the old one", async () => {
    server({ status: 401 });
    open();
    await pick();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("You are signed out");
    await click("Not now");
    expect(screen.getByText(/Log in, then try again/)).toBeInTheDocument();
    expect(setProfileAvatar).not.toHaveBeenCalled();
  });

  it("refuses another type and a file of 4 MB before the upload", async () => {
    const sent = server();
    open();
    await pick(new File(["x"], "a.svg", { type: "image/svg+xml" }));
    expect(screen.getByText("Choose a JPG, PNG, WebP, AVIF or GIF photo.")).toBeInTheDocument();
    const big = new File(["x"], "a.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: 4 * 1024 * 1024 });
    await pick(big);
    expect(screen.getByText("Choose a picture under 4 MB.")).toBeInTheDocument();
    expect(sent).not.toHaveBeenCalled();
  });

  it("refused by the host as too large: says so, without a button that can't work", async () => {
    server({ status: 413 });
    open();
    await pick();
    expect(screen.getByText("Choose a picture under 4 MB.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("Remove shows the built-in picture at once and has Undo", async () => {
    open();
    await click("Remove");
    expect(setProfileAvatar).toHaveBeenLastCalledWith(null);
    expect(draft.profile!.avatarUrl).toBeNull();
    expect(screen.getByRole("button", { name: "Upload" })).toHaveFocus();
    await click("Undo");
    expect(setProfileAvatar).toHaveBeenLastCalledWith(OLD);
    expect(draft.profile!.avatarUrl).toBe(OLD);
  });

  it("a new portrait takes away the Undo of the removed one", async () => {
    server({ status: 201, url: NEW });
    open();
    await click("Remove");
    await pick();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});
