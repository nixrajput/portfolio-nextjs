import { NextRequest, NextResponse } from "next/server";
import { PICTURE_MAX, PICTURE_TOO_LARGE } from "@/lib/limits";
import { submitTestimonial } from "@/lib/testimonials/submit";

export const runtime = "nodejs"; // sharp requires the Node runtime

/** The largest photo, and 64 KB for the texts. */
const MAX_REQUEST = PICTURE_MAX + 64 * 1024;

/** The form of a request, or the status that says why there is none. */
async function readForm(req: NextRequest): Promise<FormData | 400 | 413> {
  if (Number(req.headers.get("content-length")) > MAX_REQUEST) return 413;
  // A request does not have to say its size, so the bytes are counted too.
  let size = 0;
  const counted = req.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(piece, to) {
        size += piece.byteLength;
        if (size > MAX_REQUEST) to.error(new Error("Request too large"));
        else to.enqueue(piece);
      },
    }),
  );
  const headers = { "content-type": req.headers.get("content-type") ?? "" };
  try {
    return await new Response(counted, { headers }).formData();
  } catch {
    return size > MAX_REQUEST ? 413 : 400;
  }
}

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  if (typeof form === "number") {
    const error =
      form === 413
        ? PICTURE_TOO_LARGE
        : "We couldn't read this form. Reload the page and try again.";
    return NextResponse.json({ error }, { status: form });
  }
  const result = await submitTestimonial(form, req.headers);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
