import { artMarkup } from "@/lib/art/read";
import { getStoredProject } from "@/lib/projects";

export const revalidate = 43200;

// None at build time: each address is made on its first request and kept.
export function generateStaticParams() {
  return [];
}

/** The drawing of a project as a file. next.config.js gives this address its own headers. */
export async function GET(_request: Request, { params }: { params: Promise<{ repo: string }> }) {
  const { repo } = await params;
  // Anyone can ask for any name here, so an unknown or hidden one ends after one query.
  const project = await getStoredProject(repo);
  const svg = project && (await artMarkup(project));
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8" } });
}
