import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminError from "@/app/admin/error";
import type { ActionResult } from "@/lib/admin-error";
import type { DashboardData } from "@/lib/dashboard";
import type { Word } from "@/lib/testimonials/words";
import { Dashboard } from "../dashboard/Dashboard";
import { Ask } from "../kit/Ask";
import { PageNote } from "../kit/Note";
import { Toasts } from "../kit/Toasts";
import { Words } from "./Words";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/admin" }));

const { server, restoreDeleted } = vi.hoisted(() => ({
  server: {
    approveTestimonial: vi.fn(),
    rejectTestimonial: vi.fn(),
    waitTestimonial: vi.fn(),
    toggleFeatured: vi.fn(),
    deleteTestimonial: vi.fn(),
  },
  restoreDeleted: vi.fn(),
}));
vi.mock("@/lib/testimonials/actions", () => server);
vi.mock("@/app/admin/actions", () => ({ restoreDeleted }));

const refused: ActionResult = { ok: false, kind: "server", message: "Something went wrong." };

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.clearAllMocks();
  for (const action of [...Object.values(server), restoreDeleted])
    action.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

const word = (id: string, more: Partial<Word> = {}): Word => ({
  id,
  status: "pending",
  featured: false,
  twice: false,
  email: null,
  sent: "2026-12-29, 9:14 PM IST",
  voice: { name: id, relationship: "Colleague", content: "A text", imageUrl: null, links: [] },
  ...more,
});
const ALL = [
  word("Ann", { email: "ann@example.test", twice: true }),
  word("Ann again", { email: "ann@example.test", twice: true }),
  word("Ben", { status: "approved" }),
  word("Cem", { status: "approved" }),
  word("Dee", { status: "rejected" }),
];

const page = (words: Word[]) => (
  <>
    <PageNote />
    <Words words={words} />
    <Toasts />
    <Ask />
  </>
);
const names = () =>
  [...document.querySelectorAll(".read figcaption strong")].map((el) => el.textContent);
const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const tab = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

describe("testimonials", () => {
  it("Waiting: shows who waits first, with the email address and the counts", async () => {
    render(page(ALL));
    expect(names()).toEqual(["Ann", "Ann again"]);
    expect(screen.getAllByText("ann@example.test, only you see this")).toHaveLength(2);
    expect(screen.getAllByText("Sent 2026-12-29, 9:14 PM IST")).toHaveLength(2);
    expect(tab("Waiting")).toHaveTextContent("Waiting2");
    expect(tab("Published")).toHaveTextContent("Published2");
    expect(tab("Rejected")).toHaveTextContent("Rejected1");
    expect(screen.queryByRole("button", { name: /Show first/ })).toBeNull();
  });

  it("two testimonials with the same email address show the hint", () => {
    render(page(ALL));
    expect(screen.getAllByText("Maybe sent twice")).toHaveLength(2);
  });

  it("the links of the sender can be opened before the decision, web addresses only", () => {
    const links = [
      { kind: "linkedin", url: "https://www.linkedin.com/in/zz-ann" },
      { kind: "website", url: "http://example.test" },
      { kind: "github", url: "javascript:alert(1)" },
    ] as const;
    render(page([word("Ann", { voice: { ...word("Ann").voice, links: [...links] } })]));
    // The picture of the card is inert, so only the links beside it can be used.
    const inCard = within(document.querySelector<HTMLElement>(".read")!).getAllByRole("link");
    const usable = inCard.filter((a) => !a.closest("[inert]"));
    expect(usable.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["LinkedIn", "https://www.linkedin.com/in/zz-ann"],
      ["Website", "http://example.test"],
    ]);
    expect(usable[0]).toHaveAccessibleName("LinkedIn: Ann");
    expect(usable[0]).toHaveAttribute("target", "_blank");
    expect(usable[0]).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("Published and Rejected: each has its own actions", async () => {
    render(page(ALL));
    await userEvent.click(tab("Published"));
    expect(names()).toEqual(["Ben", "Cem"]);
    expect(screen.queryByRole("button", { name: /^Approve/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Take off the site: Ben" })).toBeVisible();
    await userEvent.click(tab("Rejected"));
    expect(names()).toEqual(["Dee"]);
    expect(screen.getByRole("button", { name: "Approve: Dee" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Reject:/ })).toBeNull();
  });

  it("Undo after Approve puts it back to waiting", async () => {
    render(page(ALL));
    await click("Approve: Ann");
    expect(server.approveTestimonial).toHaveBeenCalledWith("Ann");
    expect(names()).toEqual(["Ann again"]);
    expect(tab("Published")).toHaveTextContent("Published3");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    await click("Undo");
    expect(server.waitTestimonial).toHaveBeenCalledWith("Ann");
    expect(names()).toEqual(["Ann", "Ann again"]);
  });

  it("a refused decision goes back and says so", async () => {
    server.approveTestimonial.mockResolvedValue(refused);
    render(page(ALL));
    await click("Approve: Ann");
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't save your decision");
    expect(names()).toEqual(["Ann", "Ann again"]);
  });

  it("a second decision stays while the page brings the answer of the first", async () => {
    let answer!: (result: ActionResult) => void;
    server.rejectTestimonial.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { rerender } = render(page(ALL));
    await click("Approve: Ann");
    await click("Reject: Ann again");
    const first = ALL.map((w) => (w.id === "Ann" ? { ...w, status: "approved" as const } : w));
    rerender(page(first));
    expect(names()).toEqual([]);
    await act(async () => answer({ ok: true }));
    // The server has the last word, also about what this page has changed.
    rerender(page(ALL));
    expect(names()).toEqual(["Ann", "Ann again"]);
  });

  it("Show first puts a published one before the others", async () => {
    render(page(ALL));
    await userEvent.click(tab("Published"));
    await click("Show first: Cem");
    expect(server.toggleFeatured).toHaveBeenCalledWith("Cem", true);
    expect(names()).toEqual(["Cem", "Ben"]);
    await click("Do not show first: Cem");
    expect(server.toggleFeatured).toHaveBeenLastCalledWith("Cem", false);
  });

  it("Delete a testimonial?: asks, keeps it on No, and Undo brings it back", async () => {
    server.deleteTestimonial.mockResolvedValue({ ok: true, undo: "sealed" });
    render(page(ALL));
    await click("Delete: Ann");
    const dialog = screen.getByRole("alertdialog", { name: "Delete this testimonial?" });
    expect(within(dialog).getByRole("button", { name: "Keep it" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    expect(server.deleteTestimonial).not.toHaveBeenCalled();
    await click("Delete: Ann");
    await click("Delete");
    expect(server.deleteTestimonial).toHaveBeenCalledWith("Ann");
    await click("Undo");
    expect(restoreDeleted).toHaveBeenCalledWith("sealed");
  });

  it("a refused delete keeps the card usable", async () => {
    server.deleteTestimonial.mockResolvedValue(refused);
    render(page(ALL));
    await click("Delete: Ann");
    await click("Delete");
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't delete it");
    expect(names()).toEqual(["Ann", "Ann again"]);
    expect(document.querySelector("[aria-busy=true]")).toBeNull();
  });

  it("All read, and no entry in the other two: says so", async () => {
    render(page([]));
    expect(screen.getByRole("heading", { name: "Nothing waits for you" })).toBeVisible();
    await userEvent.click(tab("Published"));
    expect(screen.getByRole("heading", { name: "No testimonial on your site yet" })).toBeVisible();
    await userEvent.click(tab("Rejected"));
    expect(screen.getByRole("heading", { name: "No rejected testimonials" })).toBeVisible();
  });
});

const project = (title: string) => ({
  repo: title.toLowerCase(),
  title,
  language: null,
  hidden: false,
  picture: { type: "plain" } as const,
});
const EMPTY: DashboardData = { words: [], bare: [], bareCount: 0, picks: [], tally: [] };
const dashboard = (data: Partial<DashboardData>) => (
  <>
    <Dashboard data={{ ...EMPTY, ...data }} />
    <Toasts />
  </>
);

describe("dashboard", () => {
  it("Dashboard: shows the first that waits, the projects without a picture and the picks", () => {
    render(
      dashboard({
        words: ALL.slice(0, 2),
        bare: [{ ...project("Kiln"), hidden: true }],
        bareCount: 5,
        picks: [project("Siphon"), project("Orbit")],
        tally: [{ href: "/admin/skills", label: "Skills", n: 12, sub: "in 3 groups" }],
      }),
    );
    expect(screen.getByText("waiting for you").textContent).toBe("waiting for you");
    expect(screen.getByRole("heading", { name: "2 testimonials wait for you" })).toBeVisible();
    expect(names()).toEqual(["Ann"]);
    expect(screen.getByRole("heading", { name: "5 projects without a picture" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Choose a picture for Kiln" })).toHaveAttribute(
      "href",
      "/admin/projects/kiln",
    );
    expect(screen.getByText("Hidden")).toBeVisible();
    expect(screen.getByRole("link", { name: /12.*Skills.*in 3 groups/ })).toBeVisible();
    expect(screen.getByRole("link", { name: "1 Siphon" })).toHaveAttribute(
      "href",
      "/admin/projects/siphon",
    );
  });

  it("after a decision the next one comes", async () => {
    render(dashboard({ words: ALL.slice(0, 2) }));
    await click("Approve: Ann");
    expect(names()).toEqual(["Ann again"]);
    expect(screen.getByRole("heading", { name: "1 testimonial waits for you" })).toBeVisible();
  });

  it("Nothing waits", () => {
    render(dashboard({}));
    expect(screen.getByText("Everything is done")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Nothing waits for you" })).toBeVisible();
    expect(screen.getByText(/You have no top picks yet/)).toBeVisible();
  });

  it("Dashboard does not load: says so and offers to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reset = vi.fn();
    render(<AdminError error={new Error("zz-cause")} reset={reset} />);
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load your dashboard");
    expect(screen.queryByText(/zz-cause/)).toBeNull();
    await click("Try again");
    expect(reset).toHaveBeenCalled();
  });
});
