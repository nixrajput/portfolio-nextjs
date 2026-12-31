import Link from "next/link";
import { FolderGit2 } from "lucide-react";

export default function ProjectNotFound() {
  return (
    <div className="none">
      <FolderGit2 className="i" aria-hidden />
      <h1>This project is gone</h1>
      <p>It was deleted or has a new repository name.</p>
      <Link className="btn secondary wet" href="/admin/projects">
        Show all projects
      </Link>
    </div>
  );
}
