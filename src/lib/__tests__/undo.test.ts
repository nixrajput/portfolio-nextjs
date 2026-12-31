// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { returning, values } = vi.hoisted(() => ({ returning: vi.fn(), values: vi.fn() }));
vi.mock("@/db/client", () => ({
  db: {
    delete: () => ({ where: () => ({ returning }) }),
    insert: () => ({ values }),
  },
}));

import { putBack, takeOut } from "@/lib/undo";

const row = {
  id: "0d0b16aa-0000-4000-8000-000000000001",
  name: "zz-dummy",
  status: "approved",
  order: 4,
  featured: true,
  createdAt: new Date("2026-01-02T03:04:05.000Z"),
};

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "ci-dummy-secret");
  values.mockReset();
  returning.mockResolvedValue([row]);
});
afterEach(() => vi.unstubAllEnvs());

describe("undo of a delete", () => {
  it("puts the whole row back, with its id, its place and its date", async () => {
    await putBack(await takeOut("testimonials", row.id));
    expect(values).toHaveBeenCalledWith(row);
    expect(values.mock.calls[0]![0].createdAt).toBeInstanceOf(Date);
  });

  it("refuses a row that the server did not seal", async () => {
    const [, mark] = (await takeOut("projects", 1)).split(".");
    const forged = Buffer.from(JSON.stringify(["projects", { artSvg: "<svg/>" }])).toString(
      "base64url",
    );
    await expect(putBack(`${forged}.${mark}`)).rejects.toThrow("can't be undone");
    expect(values).not.toHaveBeenCalled();
  });

  it("says that a deleted row is gone", async () => {
    returning.mockResolvedValue([]);
    await expect(takeOut("faqs", 9)).rejects.toThrow("This entry no longer exists.");
  });

  it("fails without AUTH_SECRET", async () => {
    vi.stubEnv("AUTH_SECRET", "");
    await expect(takeOut("faqs", 1)).rejects.toThrow("AUTH_SECRET is not set");
  });
});
