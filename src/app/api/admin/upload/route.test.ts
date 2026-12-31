import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { mockAuth, mockPut } = vi.hoisted(() => ({ mockAuth: vi.fn(), mockPut: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mockAuth }));
vi.mock("@vercel/blob", () => ({ put: mockPut }));

import { POST } from "./route";

const upload = (text: string, type = "image/svg+xml") => {
  const body = new FormData();
  body.set("folder", "art");
  body.set("file", new File([text], "a.svg", { type }));
  // Without a real request: the multipart body of the test DOM is not the one of Node.
  const req = new NextRequest("http://localhost/api/admin/upload", { method: "POST" });
  req.formData = async () => body as never;
  return POST(req);
};

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.mockResolvedValue({ user: { name: "Admin" } });
});

describe("upload into the folder art", () => {
  it("answers with the cleaned drawing and stores nothing", async () => {
    const res = await upload(`<svg viewBox="0 0 9 9"><script>alert(1)</script><rect/></svg>`);
    expect(res.status).toBe(200);
    const answer = await res.json();
    expect(Object.keys(answer)).toEqual(["svg"]);
    expect(answer.svg).toMatch(/^<svg .*<rect\/><\/svg>$/);
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("says what is wrong with a file that is not a drawing", async () => {
    const res = await upload("hello");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "We couldn't read this SVG. Choose another file." });
  });

  it("asks for an SVG when the file is a picture, before it looks at the size", async () => {
    const res = await upload("x".repeat(60 * 1024), "image/png");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Choose an SVG file." });
  });

  it("needs an admin", async () => {
    mockAuth.mockResolvedValue(null);
    expect((await upload("<svg/>")).status).toBe(401);
  });
});
