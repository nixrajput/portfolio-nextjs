// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import nextConfig from "../../../../next.config";

const getProjects = vi.fn();
vi.mock("@/lib/projects", () => ({ getProjects }));
const { GET, revalidate } = await import("./route");

const row = {
  repo: "siphon",
  title: "siphon",
  language: "Rust",
  description: null,
  tags: [],
  homepage: null,
  coverImage: null,
  kind: null,
  art: "siphon",
  artSvg: null,
};
const ask = (repo: string) =>
  GET(new Request(`http://x/art/${repo}`), { params: Promise.resolve({ repo }) });

describe("GET /art/[repo]", () => {
  test("answers with the drawing as an SVG", async () => {
    getProjects.mockResolvedValue([row]);
    const response = await ask("siphon");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
    expect(await response.text()).toContain('class="siphon-art"');
    expect(revalidate).toBe(43200);
  });

  test("answers 404 for an unknown project and for one without a drawing", async () => {
    // getProjects leaves hidden projects out.
    getProjects.mockResolvedValue([row, { ...row, repo: "tile", art: null, language: null }]);
    expect((await ask("zz-unknown")).status).toBe(404);
    expect((await ask("tile")).status).toBe(404);
  });

  test("the address runs no script and loads nothing", async () => {
    const rules = await nextConfig.headers!();
    const own = rules.findIndex((r) => r.source === "/art/:repo");
    // Of two rules for one header, Next keeps the later one.
    expect(own).toBeGreaterThan(rules.findIndex((r) => r.source === "/:path*"));
    expect(rules[own]!.headers).toEqual([
      {
        key: "Content-Security-Policy",
        value: "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
      { key: "X-Content-Type-Options", value: "nosniff" },
    ]);
  });
});
