import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  BLOB_FOLDERS,
  uploadAvatar,
  uploadIcon,
  uploadProjectMedia,
  type BlobFolder,
} from "@/lib/blob";
import { cleanSvg, SvgError } from "@/lib/art/clean";

export const runtime = "nodejs"; // sharp requires the Node runtime

// Only these folders are writable from the admin uploader.
const ALLOWED_FOLDERS = new Set<BlobFolder>([
  BLOB_FOLDERS.avatar,
  BLOB_FOLDERS.skills,
  BLOB_FOLDERS.projects,
]);

// A drawing goes back to the form as text and is stored with the project, not in Blob.
const ART = "art";

/**
 * Admin-only image upload. Accepts a file + target folder, stores it in Vercel
 * Blob (SVG cleaned, raster optimized), and returns the public CDN URL. Used by the
 * admin image fields for the profile avatar, skill icons and project media.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const folder = String(formData.get("folder") || "") as BlobFolder | typeof ART;

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (folder !== ART && !ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ error: "Invalid folder" }, { status: 400 });
  }

  try {
    if (folder === ART) {
      if (file.type !== "image/svg+xml") throw new SvgError("Choose an SVG file.");
      return NextResponse.json({ svg: cleanSvg(await file.text()) });
    }

    // Each folder gets its own box: uploadIcon fits inside 128px, which is correct for a skill
    // icon and would reduce a screenshot to a thumbnail or a portrait to a blur.
    const url =
      folder === BLOB_FOLDERS.projects
        ? await uploadProjectMedia(file)
        : folder === BLOB_FOLDERS.avatar
          ? await uploadAvatar(file)
          : await uploadIcon(file, folder);
    return NextResponse.json({ url }, { status: 201 });
  } catch (err) {
    // Surface the size/type validation message without leaking internals.
    const message = err instanceof Error ? err.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
