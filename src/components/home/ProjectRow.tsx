import { Fragment } from "react";
import type { ProjectView } from "@/lib/projects";
import { Acts, Counts } from "./PickCard";

/** A project of the list below the top picks. */
export function ProjectRow({ project, hidden }: { project: ProjectView; hidden?: boolean }) {
  const kin = [project.language, ...project.tags].filter(Boolean);
  return (
    <article className="proj wet ink" data-card={project.repo} hidden={hidden}>
      <h3>{project.title}</h3>
      <Counts project={project} />
      {project.description && <p className="soft">{project.description}</p>}
      {kin.length > 0 && (
        <p className="kin">
          {kin.map((word, i) => (
            <Fragment key={i}>
              {i > 0 && <i> / </i>}
              {word}
            </Fragment>
          ))}
        </p>
      )}
      <Acts project={project} className="link wet" />
    </article>
  );
}
