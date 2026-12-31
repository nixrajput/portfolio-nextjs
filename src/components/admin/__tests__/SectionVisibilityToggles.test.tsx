import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { SectionVisibilityToggles } from "../SectionVisibilityToggles";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/settings",
}));
// The server never answers.
vi.mock("@/app/admin/actions", () => ({ setSectionVisibility: () => new Promise(() => {}) }));

afterEach(cleanup);

it("a switch flips at once, before the server answers", async () => {
  render(<SectionVisibilityToggles visibility={{}} />);
  const about = screen.getByRole("switch", { name: "About section, visible" });
  await userEvent.click(about);
  expect(about).toHaveAttribute("aria-checked", "false");
});
