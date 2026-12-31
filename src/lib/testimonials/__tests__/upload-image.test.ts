import { beforeEach, describe, expect, it, vi } from "vitest";

const putMock = vi.fn();
vi.mock("@vercel/blob", () => ({ put: (...a: unknown[]) => putMock(...a) }));

vi.mock("sharp", () => {
  const chain = {
    metadata: vi.fn().mockResolvedValue({ width: 9, height: 9 }),
    resize: vi.fn().mockReturnThis(),
    webp: vi.fn().mockReturnThis(),
    toBuffer: vi.fn().mockResolvedValue(Buffer.from("optimized")),
  };
  return { default: vi.fn(() => chain) };
});

import sharp from "sharp";
import { optimizeAndUploadAvatar, PhotoRefused } from "../upload-image";

const PNG = "\x89PNG\r\n\x1a\n";

/** A file that starts with these bytes, one for each character. */
function fakeFile(type: string, size: number, start = PNG): File {
  const bytes = new Uint8Array(size);
  bytes.set([...start].map((c) => c.charCodeAt(0)));
  return new File([bytes], "a.png", { type });
}

describe("optimizeAndUploadAvatar", () => {
  beforeEach(() => {
    putMock.mockReset().mockResolvedValue({ url: "https://blob.test/x.webp" });
  });

  it("optimizes to 512px square webp and returns the blob url", async () => {
    const url = await optimizeAndUploadAvatar(fakeFile("image/png", 1000));
    expect(url).toBe("https://blob.test/x.webp");
    const chain = (sharp as unknown as ReturnType<typeof vi.fn>).mock.results[0]!.value;
    expect(chain.resize).toHaveBeenCalledWith(512, 512, {
      fit: "cover",
      position: "center",
    });
    expect(chain.webp).toHaveBeenCalledWith({ quality: 80 });
    expect(putMock).toHaveBeenCalledWith(
      expect.stringMatching(/^testimonials\/.+\.webp$/),
      expect.any(Buffer),
      expect.objectContaining({
        access: "public",
        contentType: "image/webp",
      }),
    );
  });

  it("rejects unsupported types", async () => {
    await expect(optimizeAndUploadAvatar(fakeFile("application/pdf", 100))).rejects.toThrow(
      "Choose a JPG, PNG, WebP, AVIF or GIF photo.",
    );
  });

  it.each([
    ["an SVG", '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'],
    ["an SVG after an XML line", '<?xml version="1.0"?><svg/>'],
    ["a PDF", "%PDF-1.7"],
    ["a sound in a RIFF box", "RIFF\x24\0\0\0WAVEfmt "],
    ["a film in an ftyp box", "\0\0\0\x20ftypisom\0\0\x02\0isomiso2"],
  ])("refuses %s that claims to be a PNG", async (_, start) => {
    const before = vi.mocked(sharp).mock.calls.length;
    await expect(optimizeAndUploadAvatar(fakeFile("image/png", 200, start))).rejects.toThrow(
      PhotoRefused,
    );
    expect(sharp).toHaveBeenCalledTimes(before);
    expect(putMock).not.toHaveBeenCalled();
  });

  it.each([
    ["JPEG", "image/jpeg", "\xff\xd8\xff\xe0"],
    ["PNG", "image/png", PNG],
    ["GIF", "image/gif", "GIF89a"],
    ["WebP", "image/webp", "RIFF\x24\0\0\0WEBPVP8 "],
    ["AVIF", "image/avif", "\0\0\0\x1cftypavif\0\0\0\0avifmif1"],
    ["AVIF of another brand", "image/avif", "\0\0\0\x1cftypmif1\0\0\0\0mif1avif"],
  ])("takes a real %s", async (_, type, start) => {
    await expect(optimizeAndUploadAvatar(fakeFile(type, 100, start))).resolves.toContain("https:");
  });

  it("rejects oversize files", async () => {
    await expect(optimizeAndUploadAvatar(fakeFile("image/png", 4 * 1024 * 1024))).rejects.toThrow(
      "Choose a picture under 4 MB.",
    );
  });
});
