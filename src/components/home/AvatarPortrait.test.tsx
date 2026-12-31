import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AvatarPortrait } from "./AvatarPortrait";

afterEach(cleanup);

describe("AvatarPortrait", () => {
  // The click alone does not focus the button, as in Safari.
  it("gives the focus back to its button when the full picture closes", async () => {
    render(<AvatarPortrait src="/images/nikhil.png" name="Ada Lovelace" />);
    const button = screen.getByRole("button", { name: /view portrait/i });
    fireEvent.click(button);
    const dialog = await screen.findByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  });
});
