import { drizzle } from "drizzle-orm/pg-proxy";
import { expect, test, vi } from "vitest";
import { getTestimonials } from "./queries";

// The real query builder, with a stand-in for the wire. It keeps what would go to Postgres.
const sent = vi.hoisted(() => [] as { sql: string; params: unknown[] }[]);
vi.mock("@/db/client", () => ({
  db: drizzle(async (sql, params) => {
    sent.push({ sql, params });
    const row = ["1", "Jane", "Colleague", "Words.", null, "https://li.test", null, null, null, ""];
    return { rows: [row] };
  }),
}));
vi.mock("@/lib/projects", () => ({ getProjects: vi.fn() }));
vi.mock("@/lib/github-cache", () => ({ getCachedUserStats: vi.fn() }));

test("reads approved testimonials only, the featured ones first, and no email address", async () => {
  const rows = await getTestimonials();
  const [{ sql, params }] = sent;
  expect(sql).toContain('where "testimonials"."status" = $1');
  expect(params).toEqual(["approved"]);
  expect(sql).toContain('order by "testimonials"."featured" desc, "testimonials"."order" asc');
  expect(sql).not.toMatch(/email|\*/i);
  expect(rows).toEqual([
    {
      id: "1",
      name: "Jane",
      relationship: "Colleague",
      content: "Words.",
      imageUrl: null,
      links: [{ kind: "linkedin", url: "https://li.test" }],
    },
  ]);
});
