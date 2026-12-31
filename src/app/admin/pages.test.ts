import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, dbAccess } = vi.hoisted(() => ({ auth: vi.fn(), dbAccess: vi.fn() }));

vi.mock("@/auth", () => ({ auth, signIn: vi.fn(), signOut: vi.fn() }));
// Only the build of Next.js knows the fonts.
vi.mock("next/font/local", () => ({ default: () => ({ variable: "" }) }));
vi.mock("@/db/client", () => ({
  db: new Proxy(
    {},
    {
      get(_target, method) {
        dbAccess(method);
        throw new Error("The page read the database before it checked the session");
      },
    },
  ),
}));

const pages = readdirSync(__dirname, { recursive: true, encoding: "utf8" }).filter((file) =>
  /(^|\/)page\.tsx$/.test(file),
);
// Loaded before the tests: the first page brings much code, and its test would count that as its own time.
const loaded = new Map<string, { default: (props: object) => Promise<unknown> }>();
for (const file of pages) loaded.set(file, await import(join(__dirname, file)));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("admin pages without a session", () => {
  it("finds the pages", () => {
    expect(pages).toContain("page.tsx");
    expect(pages).toContain("testimonials/page.tsx");
    expect(pages).toContain("projects/[repo]/page.tsx");
  });

  it.each(pages)("%s goes to /login and runs no query", async (file) => {
    auth.mockResolvedValue(null);
    const { default: Page } = loaded.get(file)!;
    const props = {
      params: Promise.resolve({ repo: "siphon" }),
      searchParams: Promise.resolve({}),
    };

    await expect((async () => Page(props))()).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;\w+;\/login;/),
    });
    expect(dbAccess).not.toHaveBeenCalled();
  });
});
