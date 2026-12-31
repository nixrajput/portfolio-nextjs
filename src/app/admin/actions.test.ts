import { describe, expect, it, vi, beforeEach } from "vitest";

// Hoisted, because the vi.mock factories below are hoisted too
const { mockAuth, mockSet, mockValues, mockReturning, mockLimit, tx, mockTransaction } = vi.hoisted(
  () => {
    const mockReturning = vi.fn();
    const mockSet = vi.fn(() => ({
      where: () => ({ returning: mockReturning }),
      returning: mockReturning,
    }));
    const tx = { update: vi.fn(() => ({ set: mockSet })) };
    return {
      mockAuth: vi.fn(),
      mockSet,
      mockValues: vi.fn().mockResolvedValue(undefined),
      mockReturning,
      mockLimit: vi.fn(),
      tx,
      mockTransaction: vi.fn((run: (t: typeof tx) => Promise<void>) => run(tx)),
    };
  },
);

// Mock DB so no DATABASE_URL is needed
vi.mock("@/db/client", () => ({
  db: {
    insert: vi.fn(() => ({ values: mockValues })),
    select: vi.fn(() => ({ from: () => ({ limit: mockLimit }) })),
    update: vi.fn(() => ({ set: mockSet })),
    delete: vi.fn(() => ({ where: () => ({ returning: mockReturning }) })),
    transaction: mockTransaction,
  },
}));

// Mock next/cache so revalidatePath and revalidateTag are no-ops in tests
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

// Auth mock — default to unauthenticated; individual tests override
vi.mock("@/auth", () => ({ auth: mockAuth }));

import { db } from "@/db/client";
import { revalidatePath } from "next/cache";
import {
  createProject,
  updateProject,
  updateExperience,
  updateSkill,
  updateService,
  updateSocialLink,
  updateFundingLink,
  updateFaq,
  deleteProject,
  reorderProjects,
  reorderFaqs,
  reorderTaglines,
  updateProfile,
  setSectionVisibility,
  createTagline,
  updateTagline,
  deleteTagline,
} from "./actions";

function authedSession() {
  return { user: { name: "Admin", email: "admin@example.com" } };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "ci-dummy-secret");
  mockReturning.mockResolvedValue([{ id: 1 }]);
  mockLimit.mockResolvedValue([{ id: 1 }]);
});

describe("requireAdmin guard", () => {
  it("answers signed-out when there is no session", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(
      createProject({
        repo: "test-repo",
        title: "Test",
        tags: [],
        featured: false,
        order: 0,
        hidden: false,
        screenshots: [],
      }),
    ).resolves.toMatchObject({ kind: "signed-out" });
  });

  it("answers signed-out when session has no user", async () => {
    mockAuth.mockResolvedValue({ user: null });
    await expect(deleteProject(1)).resolves.toMatchObject({ kind: "signed-out" });
  });

  it("allows action when session has a user", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await expect(deleteProject(1)).resolves.toMatchObject({ ok: true });
  });
});

describe("zod validation", () => {
  beforeEach(() => {
    mockAuth.mockResolvedValue(authedSession());
  });

  it("rejects a project with an invalid repo slug (URL instead of slug)", async () => {
    await expect(
      createProject({
        repo: "https://github.com/nixrajput/test",
        title: "Test",
        tags: [],
        featured: false,
        order: 0,
        hidden: false,
        screenshots: [],
      }),
    ).resolves.toMatchObject({ kind: "invalid" });
  });

  it("rejects a project with an empty title", async () => {
    await expect(
      createProject({
        repo: "valid-repo",
        title: "",
        tags: [],
        featured: false,
        order: 0,
        hidden: false,
        screenshots: [],
      }),
    ).resolves.toMatchObject({ kind: "invalid" });
  });

  it("accepts a valid project", async () => {
    await expect(
      createProject({
        repo: "valid-repo",
        title: "Valid",
        tags: [],
        featured: false,
        order: 0,
        hidden: false,
        screenshots: [],
      }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("rejects updateProfile with empty name", async () => {
    await expect(
      updateProfile({
        name: "",
        bio: "b",
        stats: {},
        roles: [],
      }),
    ).resolves.toMatchObject({ kind: "invalid" });
  });

  it("rejects reorderProjects with non-integer id", async () => {
    await expect(reorderProjects({ items: [{ id: 1.5, order: 0 }] })).resolves.toMatchObject({
      kind: "invalid",
    });
  });

  it("accepts valid reorderProjects input", async () => {
    await expect(
      reorderProjects({
        items: [
          { id: 1, order: 0 },
          { id: 2, order: 1 },
        ],
      }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("accepts valid updateProject input", async () => {
    await expect(
      updateProject(1, {
        repo: "repo-slug",
        title: "T",
        tags: [],
        featured: false,
        order: 0,
        hidden: false,
        screenshots: [],
      }),
    ).resolves.toMatchObject({ ok: true });
  });
});

describe("taglines", () => {
  it("blocks creating a tagline without a session", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(createTagline({ text: "Hi", active: true, order: 0 })).resolves.toMatchObject({
      kind: "signed-out",
    });
  });

  it("rejects an empty tagline text", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await expect(createTagline({ text: "", active: true, order: 0 })).resolves.toMatchObject({
      kind: "invalid",
    });
    await expect(createTagline({ text: "   ", active: true, order: 0 })).resolves.toMatchObject({
      kind: "invalid",
    });
  });

  it("accepts a valid tagline and updates/deletes by uuid", async () => {
    mockAuth.mockResolvedValue(authedSession());
    const id = "11111111-1111-4111-8111-111111111111";
    await expect(
      createTagline({ text: "Rise above limits", active: true, order: 0 }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      updateTagline(id, { text: "Ship it", active: false, order: 1 }),
    ).resolves.toMatchObject({ ok: true });
    await expect(deleteTagline(id)).resolves.toMatchObject({ ok: true });
  });
});

const UUID = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const project = {
  repo: "siphon",
  title: "Siphon",
  tags: [],
  featured: false,
  order: 0,
  hidden: false,
  screenshots: [],
};

describe("reorder", () => {
  it("reorderFaqs and reorderTaglines need an admin", async () => {
    mockAuth.mockResolvedValue(null);
    await expect(reorderFaqs({ items: [{ id: 1, order: 0 }] })).resolves.toMatchObject({
      kind: "signed-out",
    });
    await expect(reorderTaglines([UUID])).resolves.toMatchObject({ kind: "signed-out" });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("writes in the order of the ids, so two reorders never wait for each other", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await reorderFaqs({
      items: [
        { id: 10, order: 0 },
        { id: 9, order: 1 },
      ],
    });
    await reorderTaglines([UUID_2, UUID]);
    expect(mockSet.mock.calls).toEqual([
      [{ order: 1 }],
      [{ order: 0 }],
      [{ order: 1 }],
      [{ order: 0 }],
    ]);
  });

  it("refuses an id that comes twice", async () => {
    mockAuth.mockResolvedValue(authedSession());
    const items = [
      { id: 1, order: 0 },
      { id: 1, order: 1 },
    ];
    await expect(reorderFaqs({ items })).resolves.toMatchObject({
      kind: "invalid",
      message: "Each entry can have only one place.",
    });
    await expect(reorderTaglines([UUID, UUID])).resolves.toMatchObject({
      kind: "invalid",
      message: "Each entry can have only one place.",
    });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("writes every place in one transaction", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await reorderFaqs({
      items: [
        { id: 3, order: 0 },
        { id: 7, order: 1 },
      ],
    });
    await reorderTaglines([UUID, UUID_2]);
    expect(mockTransaction).toHaveBeenCalledTimes(2);
    expect(tx.update).toHaveBeenCalledTimes(4);
    expect(db.update).not.toHaveBeenCalled();
    expect(mockSet.mock.calls).toEqual([
      [{ order: 0 }],
      [{ order: 1 }],
      [{ order: 0 }],
      [{ order: 1 }],
    ]);
  });

  it("a reorder with one unknown id changes nothing", async () => {
    mockAuth.mockResolvedValue(authedSession());
    mockReturning.mockResolvedValueOnce([{ id: 1 }]).mockResolvedValueOnce([]);
    const items = [
      { id: 1, order: 0 },
      { id: 999, order: 1 },
    ];
    // The error leaves the transaction, so Postgres takes the first write back.
    await expect(reorderProjects({ items })).resolves.toMatchObject({ kind: "gone" });
    await expect(mockTransaction.mock.results[0]!.value).rejects.toThrow();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses a tagline id that is not a uuid", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await expect(reorderTaglines(["1"])).resolves.toMatchObject({ kind: "invalid" });
    expect(mockTransaction).not.toHaveBeenCalled();
  });
});

describe("a deleted record", () => {
  const link = { url: "https://x.test", order: 0 };
  it.each([
    ["project", () => updateProject(1, project)],
    [
      "experience",
      () =>
        updateExperience(1, {
          role: "a",
          org: "b",
          period: "c",
          isCurrent: false,
          description: [],
          order: 0,
        }),
    ],
    ["skill", () => updateSkill(1, { name: "a", iconPath: "/b.svg", category: "c", order: 0 })],
    ["service", () => updateService(1, { title: "a", description: "b", order: 0 })],
    ["social link", () => updateSocialLink(1, { platform: "a", ...link })],
    ["funding link", () => updateFundingLink(1, { label: "a", primary: false, ...link })],
    ["FAQ", () => updateFaq(1, { question: "a", answer: "b", order: 0 })],
    ["tagline", () => updateTagline(UUID, { text: "a", active: true, order: 0 })],
  ])("an update of a deleted %s throws", async (_, update) => {
    mockAuth.mockResolvedValue(authedSession());
    mockReturning.mockResolvedValue([]);
    await expect(update()).resolves.toMatchObject({ kind: "gone" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("an update", () => {
  beforeEach(() => mockAuth.mockResolvedValue(authedSession()));

  it.each([
    ["experience", () => updateExperience(1, { location: null }), { location: null }],
    ["skill", () => updateSkill(1, { name: "a" }), { name: "a" }],
    ["service", () => updateService(1, { shortDescription: null }), { shortDescription: null }],
    ["social link", () => updateSocialLink(1, { platform: "a" }), { platform: "a" }],
    ["funding link", () => updateFundingLink(1, { label: "a" }), { label: "a" }],
    ["FAQ", () => updateFaq(1, { answer: "a" }), { answer: "a" }],
    ["tagline", () => updateTagline(UUID, { active: false }), { active: false }],
    ["profile", () => updateProfile({ roles: [] }), { roles: [], updatedAt: expect.any(Date) }],
  ])("of a %s writes only what it got", async (_, update, written) => {
    await expect(update()).resolves.toEqual({ ok: true });
    expect(mockSet.mock.calls).toEqual([[written]]);
  });

  it("without a change writes nothing, and still checks what it got", async () => {
    await expect(updateFaq(1, {})).resolves.toEqual({ ok: true });
    await expect(updateProject(1, {})).resolves.toEqual({ ok: true });
    await expect(updateFaq(1, { answer: "" })).resolves.toMatchObject({ kind: "invalid" });
    await expect(updateProfile({ name: " " })).resolves.toMatchObject({ kind: "invalid" });
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("the first save of the profile makes the row with its defaults", async () => {
    mockLimit.mockResolvedValue([]);
    await expect(updateProfile({ name: "a" })).resolves.toMatchObject({ kind: "invalid" });
    await expect(updateProfile({ name: "a", bio: "b" })).resolves.toEqual({ ok: true });
    expect(mockValues).toHaveBeenCalledExactlyOnceWith({ name: "a", bio: "b", roles: [] });
  });
});

describe("the switches of the sections", () => {
  beforeEach(() => mockAuth.mockResolvedValue(authedSession()));

  it("are written without reading them first", async () => {
    await expect(setSectionVisibility({ faq: false })).resolves.toEqual({ ok: true });
    expect(mockSet).toHaveBeenCalledOnce();
    expect(db.select).not.toHaveBeenCalled();
    mockReturning.mockResolvedValue([]);
    await expect(setSectionVisibility({ faq: false })).resolves.toMatchObject({
      message: "Save your profile first.",
    });
  });

  it.each([{ weather: true }, { hero: false }, { faq: "no" }, { faq: null }, "faq", null])(
    "take known sections and true or false only: %j",
    async (map) => {
      await expect(setSectionVisibility(map as never)).resolves.toMatchObject({ kind: "invalid" });
      expect(mockSet).not.toHaveBeenCalled();
    },
  );
});

describe("an update of a project", () => {
  it("writes only the fields that it got, without the defaults of the others", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await expect(updateProject(1, { featured: true })).resolves.toEqual({ ok: true });
    await updateProject(1, { title: "New", tags: undefined });
    expect(mockSet.mock.calls).toEqual([[{ featured: true }], [{ title: "New" }]]);
  });

  it("still checks what it got", async () => {
    mockAuth.mockResolvedValue(authedSession());
    for (const wrong of [{ repo: "a/b" }, { coverImage: "javascript:alert(1)" }, { title: "" }])
      await expect(updateProject(1, wrong)).resolves.toMatchObject({ kind: "invalid" });
    await expect(updateProject(1, { artSvg: "<p>hello</p>" })).resolves.toMatchObject({
      kind: "invalid",
    });
    expect(mockSet).not.toHaveBeenCalled();
  });
});

describe("artSvg", () => {
  const dirty = `<svg viewBox="0 0 9 9" onload="alert(1)"><script>alert(1)</script><rect id="a"/></svg>`;

  it("is cleaned again in updateProject and createProject", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await updateProject(1, { ...project, artSvg: dirty });
    await createProject({ ...project, artSvg: dirty });
    for (const [row] of [...mockSet.mock.calls, ...mockValues.mock.calls] as unknown as [
      { artSvg: string },
    ][]) {
      expect(row.artSvg).toMatch(/^<svg /);
      expect(row.artSvg).not.toMatch(/script|onload| id="a"/);
    }
    expect(mockSet).toHaveBeenCalledOnce();
    expect(mockValues).toHaveBeenCalledOnce();
  });

  it("stores nothing when the text is not a drawing", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await expect(updateProject(1, { ...project, artSvg: "<p>hello</p>" })).resolves.toMatchObject({
      kind: "invalid",
      message: "We couldn't read this SVG. Choose another file.",
    });
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("stays as it is when the form does not send it, and goes away with null", async () => {
    mockAuth.mockResolvedValue(authedSession());
    await updateProject(1, project);
    await updateProject(1, { ...project, artSvg: null });
    const rows = mockSet.mock.calls as unknown as [{ artSvg?: string | null }][];
    expect(rows[0]![0].artSvg).toBeUndefined();
    expect(rows[1]![0].artSvg).toBeNull();
  });
});
