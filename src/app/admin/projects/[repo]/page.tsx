import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProjectEditor, type Other } from "@/components/admin/projects/ProjectEditor";
import { requireAdminPage } from "@/lib/admin-page";
import { getAdminProjects } from "@/lib/admin-projects";
import { allDrawings } from "@/lib/art/read";
import "@/styles/admin-projects.css";

export const dynamic = "force-dynamic";

/** The editor of one project, and at /admin/projects/new the form for another one. */
export default async function ProjectPage({ params }: { params: Promise<{ repo: string }> }) {
  await requireAdminPage();
  const { repo } = await params;
  const [all, drawings] = await Promise.all([getAdminProjects(), allDrawings()]);
  const project = repo === "new" ? null : all.find((p) => p.repo === repo);
  if (project === undefined) notFound();

  const others: Other[] = all
    .filter((p) => p !== project)
    .map(({ id, repo, title, order, featured, hidden }) => ({
      id,
      repo,
      title,
      order,
      featured,
      hidden,
    }));

  return (
    <>
      <Link className="link wet back" href="/admin/projects">
        <ArrowLeft className="i" aria-hidden />
        Projects
      </Link>
      <p className="label">
        <span>Projects{project ? ` / ${project.repo}` : ""}</span>
        <i />
      </p>
      <header className="top-line">
        <h1>{project ? `Edit ${project.title}` : "Add project"}</h1>
      </header>
      <ProjectEditor project={project} others={others} drawings={drawings} />
    </>
  );
}
