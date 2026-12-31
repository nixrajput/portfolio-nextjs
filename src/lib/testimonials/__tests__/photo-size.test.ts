// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const put = vi.hoisted(() => vi.fn());
vi.mock("@vercel/blob", () => ({ put }));

import { uploadProjectMedia } from "@/lib/blob";
import { optimizeAndUploadAvatar, PhotoRefused } from "../upload-image";

const blank = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#e2837a" } });
const file = (bytes: Uint8Array, type: string) =>
  new File([new Uint8Array(bytes)], "photo", { type });

beforeEach(() => {
  put.mockReset().mockResolvedValue({ url: "https://blob.test/x.webp" });
});

// With the real sharp.
describe("the photo of a testimonial", () => {
  it("can have the 50 megapixels of a phone", async () => {
    const photo = file(await blank(8192, 6144).jpeg().toBuffer(), "image/jpeg");
    await expect(optimizeAndUploadAvatar(photo)).resolves.toContain("https:");
    expect(await sharp(put.mock.calls[0]![1]).metadata()).toMatchObject({
      format: "webp",
      width: 512,
      height: 512,
    });
  });

  it("is refused with more, before it is decoded", async () => {
    const png = await blank(8000, 8000).png().toBuffer();
    // Only the header is left, so a decoder would find nothing to read.
    const photo = file(png.subarray(0, 64), "image/png");
    const refused = optimizeAndUploadAvatar(photo);
    await expect(refused).rejects.toThrow(PhotoRefused);
    await expect(refused).rejects.toThrow("Choose a photo up to 50 megapixels.");
    expect(put).not.toHaveBeenCalled();
  });

  it.each([
    ["with rubbish after a true start", (png: Buffer) => [...png.subarray(0, 8), 1, 2, 3, 4]],
    ["with rubbish after a true header", (png: Buffer) => [...png.subarray(0, 40), 1, 2, 3, 4]],
  ])("is refused %s", async (_, broken) => {
    const png = await blank(20, 20).png().toBuffer();
    const refused = optimizeAndUploadAvatar(file(new Uint8Array(broken(png)), "image/png"));
    await expect(refused).rejects.toThrow(PhotoRefused);
    await expect(refused).rejects.toThrow("We couldn't open this photo. Choose another one.");
  });

  it("a fault of the storage is not the fault of the photo", async () => {
    put.mockRejectedValue(new Error("storage down"));
    const photo = file(await blank(20, 20).png().toBuffer(), "image/png");
    await expect(optimizeAndUploadAvatar(photo)).rejects.toThrow("storage down");
  });
});

it("the admin panel still takes a very long screenshot", async () => {
  const shot = file(await blank(2000, 32000).png().toBuffer(), "image/png");
  await expect(uploadProjectMedia(shot)).resolves.toContain("https:");
});
