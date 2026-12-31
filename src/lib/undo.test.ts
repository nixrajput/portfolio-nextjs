// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const { returning, limit, values } = vi.hoisted(() => ({
  returning: vi.fn(),
  limit: vi.fn(),
  values: vi.fn(),
}));
vi.mock("@/db/client", () => ({
  db: {
    delete: () => ({ where: () => ({ returning }) }),
    select: () => ({ from: () => ({ where: () => ({ limit }) }) }),
    insert: () => ({ values }),
  },
}));

import { putBack, takeOut, type TableName } from "./undo";

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "ci-dummy-secret");
  limit.mockReset().mockResolvedValue([]);
  values.mockReset().mockResolvedValue(undefined);
});

const again = async (name: TableName, row: object) => {
  returning.mockResolvedValue([row]);
  await putBack(await takeOut(name, 1));
  return values.mock.calls[0]![0];
};

it("cleans the drawing of a project", async () => {
  const artSvg = `<svg viewBox="0 0 9 9" onload="alert(1)"><script>alert(1)</script><rect width="9" height="9"/></svg>`;
  const row = await again("projects", { id: 1, repo: "a", artSvg });
  expect(row).toMatchObject({ id: 1, repo: "a", artSvg: expect.stringMatching(/^<svg .*<rect/) });
  expect(row.artSvg).not.toMatch(/script|onload/);
});

it("brings a project back without a drawing that is none", async () => {
  expect(await again("projects", { id: 1, repo: "a", artSvg: "<p>hello</p>" })).toEqual({
    id: 1,
    repo: "a",
    artSvg: null,
  });
});

it("a main funding link stays the main one only if no other took its place", async () => {
  const link = { id: 1, label: "a", primary: true };
  expect(await again("fundingLinks", link)).toEqual(link);
  values.mockClear();
  limit.mockResolvedValue([{ id: 2 }]);
  expect(await again("fundingLinks", link)).toEqual({ ...link, primary: false });
});
