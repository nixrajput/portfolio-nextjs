import { describe, expect, it, vi, beforeEach } from "vitest";

// Hoist mockAuth AND db mock fns so they can be used inside vi.mock factories
const {
  mockAuth,
  mockReturning,
  mockWhere,
  mockSet,
  mockUpdate,
  mockTransaction,
  mockDeleteWhere,
  mockDelete,
} = vi.hoisted(() => {
  const mockReturning = vi.fn();
  const mockWhere = vi.fn(() => ({ returning: mockReturning }));
  const mockSet = vi.fn().mockReturnValue({ where: mockWhere });
  const mockUpdate = vi.fn().mockReturnValue({ set: mockSet });
  const mockDeleteWhere = vi.fn(() => ({ returning: mockReturning }));
  const mockDelete = vi.fn().mockReturnValue({ where: mockDeleteWhere });
  return {
    mockAuth: vi.fn(),
    mockReturning,
    mockWhere,
    mockSet,
    mockUpdate,
    mockTransaction: vi.fn((run: (tx: { update: typeof mockUpdate }) => Promise<void>) =>
      run({ update: mockUpdate }),
    ),
    mockDeleteWhere,
    mockDelete,
  };
});

// Mock DB so no DATABASE_URL is needed
vi.mock("@/db/client", () => ({
  db: {
    update: mockUpdate,
    delete: mockDelete,
    transaction: mockTransaction,
  },
}));

// Mock next/cache so revalidatePath is a no-op in tests
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

// Auth mock — default to unauthenticated; individual tests override
vi.mock("@/auth", () => ({ auth: mockAuth }));

// Mock revalidate so revalidatePortfolio is a no-op
vi.mock("@/lib/revalidate", () => ({ revalidatePortfolio: vi.fn() }));

import { revalidatePortfolio } from "@/lib/revalidate";
import {
  approveTestimonial,
  rejectTestimonial,
  waitTestimonial,
  deleteTestimonial,
  toggleFeatured,
  reorderTestimonials,
} from "../actions";

const VALID_UUID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const VALID_UUID_2 = "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22";

function authedSession() {
  return { user: { name: "Admin", email: "admin@example.com" } };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Restore default mock return values after clearAllMocks
  mockReturning.mockResolvedValue([{ id: VALID_UUID }]);
  mockSet.mockReturnValue({ where: mockWhere });
  mockUpdate.mockReturnValue({ set: mockSet });
  vi.stubEnv("AUTH_SECRET", "ci-dummy-secret");
  mockDeleteWhere.mockReturnValue({ returning: mockReturning });
  mockDelete.mockReturnValue({ where: mockDeleteWhere });
});

describe("requireAdmin guard", () => {
  it("answers signed-out when there is no session", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(approveTestimonial(VALID_UUID)).resolves.toMatchObject({ kind: "signed-out" });
  });

  it("answers signed-out when session has no user", async () => {
    mockAuth.mockResolvedValue({ user: null });
    await expect(rejectTestimonial(VALID_UUID)).resolves.toMatchObject({ kind: "signed-out" });
  });

  it("allows action when session has a user", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await expect(deleteTestimonial(VALID_UUID)).resolves.toMatchObject({ ok: true });
  });
});

describe("approveTestimonial", () => {
  beforeEach(() => {
    mockAuth.mockResolvedValue(authedSession());
  });

  it("updates status to approved", async () => {
    await approveTestimonial(VALID_UUID);
    expect(mockUpdate).toHaveBeenCalledOnce();
    expect(mockSet).toHaveBeenCalledWith({ status: "approved" });
    expect(mockWhere).toHaveBeenCalledOnce();
  });

  it("rejects invalid UUID", async () => {
    await expect(approveTestimonial("not-a-uuid")).resolves.toMatchObject({ kind: "invalid" });
  });
});

describe("waitTestimonial", () => {
  it("puts it back to pending, only for an admin", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(waitTestimonial(VALID_UUID)).resolves.toMatchObject({ kind: "signed-out" });
    expect(mockUpdate).not.toHaveBeenCalled();
    mockAuth.mockResolvedValue(authedSession());
    await waitTestimonial(VALID_UUID);
    expect(mockSet).toHaveBeenCalledWith({ status: "pending" });
  });
});

describe("rejectTestimonial", () => {
  beforeEach(() => {
    mockAuth.mockResolvedValue(authedSession());
  });

  it("updates status to rejected", async () => {
    await rejectTestimonial(VALID_UUID);
    expect(mockUpdate).toHaveBeenCalledOnce();
    expect(mockSet).toHaveBeenCalledWith({ status: "rejected" });
    expect(mockWhere).toHaveBeenCalledOnce();
  });

  it("rejects invalid UUID", async () => {
    await expect(rejectTestimonial("bad-id")).resolves.toMatchObject({ kind: "invalid" });
  });
});

describe("deleteTestimonial", () => {
  beforeEach(() => {
    mockAuth.mockResolvedValue(authedSession());
  });

  it("deletes the row", async () => {
    await deleteTestimonial(VALID_UUID);
    expect(mockDelete).toHaveBeenCalledOnce();
    expect(mockDeleteWhere).toHaveBeenCalledOnce();
  });

  it("rejects invalid UUID", async () => {
    await expect(deleteTestimonial("not-uuid")).resolves.toMatchObject({ kind: "invalid" });
  });
});

describe("toggleFeatured", () => {
  beforeEach(() => {
    mockAuth.mockResolvedValue(authedSession());
  });

  it("sets featured: true", async () => {
    await toggleFeatured(VALID_UUID, true);
    expect(mockUpdate).toHaveBeenCalledOnce();
    expect(mockSet).toHaveBeenCalledWith({ featured: true });
    expect(mockWhere).toHaveBeenCalledOnce();
  });

  it("sets featured: false", async () => {
    await toggleFeatured(VALID_UUID, false);
    expect(mockUpdate).toHaveBeenCalledOnce();
    expect(mockSet).toHaveBeenCalledWith({ featured: false });
    expect(mockWhere).toHaveBeenCalledOnce();
  });

  it("rejects invalid UUID", async () => {
    await expect(toggleFeatured("bad", true)).resolves.toMatchObject({ kind: "invalid" });
  });
});

describe("reorderTestimonials", () => {
  beforeEach(() => {
    mockAuth.mockResolvedValue(authedSession());
  });

  it("issues updates with correct order indices", async () => {
    await reorderTestimonials([VALID_UUID, VALID_UUID_2]);
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    // First call: order 0
    expect(mockSet).toHaveBeenNthCalledWith(1, { order: 0 });
    // Second call: order 1
    expect(mockSet).toHaveBeenNthCalledWith(2, { order: 1 });
  });

  it("a reorder with one unknown id changes nothing", async () => {
    mockReturning.mockResolvedValueOnce([{ id: VALID_UUID }]).mockResolvedValueOnce([]);
    await expect(reorderTestimonials([VALID_UUID, VALID_UUID_2])).resolves.toMatchObject({
      kind: "gone",
    });
    await expect(mockTransaction.mock.results[0]!.value).rejects.toThrow();
    expect(revalidatePortfolio).not.toHaveBeenCalled();
  });

  it("refuses an id that comes twice", async () => {
    await expect(reorderTestimonials([VALID_UUID, VALID_UUID])).resolves.toMatchObject({
      kind: "invalid",
      message: "Each entry can have only one place.",
    });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("rejects empty array", async () => {
    await expect(reorderTestimonials([])).resolves.toMatchObject({ kind: "invalid" });
  });

  it("rejects array containing non-UUID strings", async () => {
    await expect(reorderTestimonials(["not-a-uuid"])).resolves.toMatchObject({ kind: "invalid" });
  });
});

describe("a deleted testimonial", () => {
  it.each([
    ["approve", () => approveTestimonial(VALID_UUID)],
    ["reject", () => rejectTestimonial(VALID_UUID)],
    ["feature", () => toggleFeatured(VALID_UUID, true)],
  ])("cannot %s", async (_, act) => {
    mockAuth.mockResolvedValue(authedSession());
    mockReturning.mockResolvedValue([]);
    await expect(act()).resolves.toMatchObject({ kind: "gone" });
    expect(revalidatePortfolio).not.toHaveBeenCalled();
  });
});
