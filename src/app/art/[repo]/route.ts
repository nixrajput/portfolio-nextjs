import { artMarkup } from "@/lib/art/read";
import { getProjects } from "@/lib/projects";

export const revalidate = 43200;

// None at build time: each address is made on its first request and kept.
export function generateStaticParams() {
  return [];
}

/** The drawing of a project as a file. next.config.js gives this address its own headers. */
export async function GET(_request: Request, { params }: { params: Promise<{ repo: string }> }) {
  const { repo } = await params;
  // getProjects leaves hidden projects out.
  const project = (await getProjects()).find((p) => p.repo === repo);
  const svg = project && (await artMarkup(project));
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8" } });
}
