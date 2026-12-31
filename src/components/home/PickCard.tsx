import type { ComponentProps } from "react";
import { Num } from "@/components/motion/Num";
import { ExternalLink, GitFork, Maximize2, Star } from "lucide-react";
import ProjectArt from "@/components/art/ProjectArt";
import { GithubIcon } from "@/components/brand/BrandIcons";
import type { ProjectView } from "@/lib/projects";
import { pluralize } from "@/utils/plural";
import "@/styles/projects.css";

export const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

export const codeUrl = (project: ProjectView) =>
  project.htmlUrl ?? `https://github.com/nixrajput/${project.repo}`;

/** Stars and forks. Nothing without data: 0 and 0 would be a claim. */
export function Counts({ project: { stars, forks } }: { project: ProjectView }) {
  if (stars === null) return null;
  return (
    <span className="counts">
      {(
        [
          [Star, stars, "star"],
          [GitFork, forks ?? 0, "fork"],
        ] as const
      ).map(([Icon, n, noun]) => (
        <span key={noun} role="img" aria-label={pluralize(n, noun)}>
          <Icon className="i" aria-hidden />
          <Num value={n} />
        </span>
      ))}
    </span>
  );
}

export function Tags({ project, max = Infinity }: { project: ProjectView; max?: number }) {
  const all = [project.language, ...project.tags].filter((tag): tag is string => !!tag);
  if (!all.length) return null;
  return (
    <ul className="tags">
      {all.slice(0, max).map((tag, i) => (
        // By place: two tags of a project may have the same words.
        <li key={i} className={i === 0 && project.language ? "main" : undefined}>
          {tag}
        </li>
      ))}
      {all.length > max && <li>+{all.length - max}</li>}
    </ul>
  );
}

/** The quick view button has no handler: ProjectsBrowser listens for ".view" on the card. */
export function Acts({ project, className }: { project: ProjectView; className: string }) {
  const { title, homepage } = project;
  return (
    <div className="acts">
      <button
        type="button"
        className={`${className} view`}
        aria-haspopup="dialog"
        aria-label={`Quick view: ${title}`}
      >
        <Maximize2 className="i" aria-hidden />
        Quick view
      </button>
      <a className={className} href={codeUrl(project)} {...EXTERNAL} aria-label={`Code: ${title}`}>
        <GithubIcon className="size-[1em] flex-none" />
        Code
      </a>
      {homepage && (
        <a className={className} href={homepage} {...EXTERNAL} aria-label={`Live: ${title}`}>
          <ExternalLink className="i" aria-hidden />
          Live
        </a>
      )}
    </div>
  );
}

/* The share of the card that the picture takes, in twelfths, from 1080 px on. */
const ART_SHARE: Record<number, number> = { 4: 4, 5: 5, 7: 3.7, 12: 5.8 };

/**
 * A top pick. width is its share of the row in twelfths, from slots(). The admin panel gives its own
 * tools as children, and its own classes and handlers.
 */
export function PickCard({
  project,
  width,
  className = "lit rise",
  children,
  ...rest
}: { project: ProjectView; width: number } & ComponentProps<"article">) {
  return (
    <article className={`pick ${className} w${width}`} data-card={project.repo} {...rest}>
      <ProjectArt
        picture={project.picture}
        title={project.title}
        language={project.language}
        sizes={`(min-width: 1080px) ${Math.round((ART_SHARE[width] ?? 12) * (100 / 12))}vw, 100vw`}
      />
      <div className="txt">
        <h3>{project.title}</h3>
        <Counts project={project} />
        {project.description && <p className="soft">{project.description}</p>}
        <Tags project={project} max={5} />
        {children ?? <Acts project={project} className="btn sm wet" />}
      </div>
    </article>
  );
}
