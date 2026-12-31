// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/testimonials/submit", () => ({ submitTestimonial: vi.fn() }));

import { submitTestimonial } from "@/lib/testimonials/submit";
import { POST } from "./route";

const submit = vi.mocked(submitTestimonial);
const URL_ = "http://localhost/api/testimonials";
const MB = 1024 * 1024;

const post = (init: ConstructorParameters<typeof NextRequest>[1]) =>
  POST(new NextRequest(URL_, { method: "POST", ...init }));

const withPhoto = (bytes: number) => {
  const form = new FormData();
  form.set("content", "é".repeat(1000));
  form.set("image", new File([new Uint8Array(bytes)], "a.png", { type: "image/png" }));
  return form;
};

/** Sends pieces of 1 MB without saying how many come, and counts those that are read. */
function endless() {
  const read = { pieces: 0 };
  const body = new ReadableStream({
    pull(to) {
      read.pieces += 1;
      if (read.pieces > 100) to.close();
      else to.enqueue(new Uint8Array(MB));
    },
  });
  return { read, body };
}

describe("POST /api/testimonials", () => {
  beforeEach(() => {
    submit.mockReset().mockResolvedValue({ ok: true });
  });

  it("reads the largest photo with all the text", async () => {
    const answer = await post({ body: withPhoto(4 * MB - 1) });
    expect(answer.status).toBe(201);
    const [form] = submit.mock.calls[0]!;
    expect(form.get("content")).toBe("é".repeat(1000));
    expect((form.get("image") as File).size).toBe(4 * MB - 1);
  });

  it("refuses a larger request before the host does, and says why", async () => {
    // Vercel answers a body over 4.5 MB itself.
    const answer = await post({ body: withPhoto(4 * MB + 100 * 1024) });
    expect(answer.status).toBe(413);
    expect(await answer.json()).toEqual({ error: "Choose a picture under 4 MB." });
  });

  it("refuses a request that says it is too large, and does not read it", async () => {
    const { read, body } = endless();
    const headers = {
      "content-type": "multipart/form-data; boundary=x",
      "content-length": String(100 * MB),
    };
    const answer = await post({ body, headers, duplex: "half" });
    expect(answer.status).toBe(413);
    // A stream fills its own buffer before anyone reads.
    expect(read.pieces).toBeLessThan(3);
    expect(submit).not.toHaveBeenCalled();
  });

  it("stops reading a request that does not say its size", async () => {
    const { read, body } = endless();
    const headers = { "content-type": "multipart/form-data; boundary=x" };
    const answer = await post({ body, headers, duplex: "half" });
    expect(answer.status).toBe(413);
    expect(read.pieces).toBeLessThan(12);
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["JSON", "application/json", "{}"],
    ["a broken form", "multipart/form-data; boundary=x", "--x\r\nrubbish"],
    ["nothing", "", undefined],
  ])("answers %s with a plain 400", async (_, type, body) => {
    const answer = await post({ body, headers: type ? { "content-type": type } : {} });
    expect(answer.status).toBe(400);
    expect(await answer.json()).toEqual({
      error: "We couldn't read this form. Reload the page and try again.",
    });
    expect(submit).not.toHaveBeenCalled();
  });
});
