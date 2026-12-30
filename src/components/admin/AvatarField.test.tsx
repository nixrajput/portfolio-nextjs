import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AvatarField } from "./AvatarField";

vi.mock("@/app/admin/actions", () => ({ setProfileAvatar: vi.fn() }));

afterEach(cleanup);

describe("AvatarField", () => {
  // The click alone does not focus the button, as in Safari.
  it("gives the focus back to its button when the full picture closes", async () => {
    render(<AvatarField defaultValue="/images/nikhil.png" />);
    const button = screen.getByRole("button", { name: "View avatar full size" });
    fireEvent.click(button);
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  });
});
