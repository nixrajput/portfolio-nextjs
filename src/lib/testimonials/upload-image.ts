import sharp from "sharp";
import { BLOB_FOLDERS, optimizeAndUploadImage, PHOTO_TYPES, UnreadableImage } from "@/lib/blob";
import { PICTURE_MAX, PICTURE_TOO_LARGE } from "@/lib/limits";

/** 50 megapixels, as phones count them: 8192 x 6144. A small file can hold far more. */
const MAX_PIXELS = 8192 * 6144;

/** A photo that the site does not take. The message is written for the sender. */
export class PhotoRefused extends Error {}

const UNREADABLE = "We couldn't open this photo. Choose another one.";

/**
 * The type of a file is what the browser claims. The first bytes say what it is: sharp would also
 * draw an SVG that claims to be a PNG.
 */
async function looksLikePhoto(file: File): Promise<boolean> {
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 32).arrayBuffer()));
  return (
    /^(\xff\xd8\xff|\x89PNG\r\n\x1a\n|GIF8[79]a|RIFF[\s\S]{4}WEBP)/.test(start) ||
    (start.slice(4, 8) === "ftyp" && /avi[fs]/.test(start.slice(8)))
  );
}

/**
 * Optimize a testimonial avatar (512px square, center-cropped WebP) and store
 * it in the Blob `testimonials/` folder. Thin wrapper over the shared blob
 * helper so testimonial uploads keep their own folder and sizing.
 */
export async function optimizeAndUploadAvatar(file: File): Promise<string> {
  if (file.size >= PICTURE_MAX) throw new PhotoRefused(PICTURE_TOO_LARGE);
  if (!PHOTO_TYPES.includes(file.type) || !(await looksLikePhoto(file)))
    throw new PhotoRefused("Choose a JPG, PNG, WebP, AVIF or GIF photo.");
  // This reads the header only.
  const { width, height } = await sharp(await file.arrayBuffer())
    .metadata()
    .catch(() => {
      throw new PhotoRefused(UNREADABLE);
    });
  if (width * height > MAX_PIXELS) throw new PhotoRefused("Choose a photo up to 50 megapixels.");
  return optimizeAndUploadImage(file, BLOB_FOLDERS.testimonials, {
    width: 512,
    height: 512,
    fit: "cover",
    maxPixels: MAX_PIXELS,
  }).catch((error: unknown) => {
    throw error instanceof UnreadableImage ? new PhotoRefused(UNREADABLE) : error;
  });
}
