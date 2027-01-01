import Link from "next/link";
import { Plus } from "lucide-react";
import { AddFromGithub } from "@/components/admin/projects/AddFromGithub";
import { ProjectList } from "@/components/admin/projects/ProjectList";
import { requireAdminPage } from "@/lib/admin-page";
import { getAdminProjects } from "@/lib/admin-projects";
import "@/styles/admin-projects.css";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  await requireAdminPage();
  const projects = await getAdminProjects();

  return (
    <>
      <p className="label">
        <span>
          <b>{projects.length}</b>projects, {projects.filter((p) => p.hidden).length} hidden
        </span>
        <i />
      </p>
      <header className="top-line">
        <div>
          <h1>Projects</h1>
          <p>Which repositories your site shows, and how.</p>
        </div>
        <div className="acts">
          <AddFromGithub />
          <Link className="btn primary lit" href="/admin/projects/new">
            <Plus className="i" aria-hidden />
            Add project
          </Link>
        </div>
      </header>
      <ProjectList projects={projects} />
    </>
  );
}
