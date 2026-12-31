import ArtMotion from "@/components/art/ArtMotion";
import { TextEffect } from "@/components/motion/TextEffect";
import type { ProjectView } from "@/lib/projects";
import { slots } from "@/lib/slots";
import { PickCard } from "./PickCard";
import { ProjectsBrowser } from "./ProjectsBrowser";
import "@/styles/projects.css";

/* Runs before the bundles: who moves while they load must not be pulled back to an old place. */
const NOTE_MOVES =
  "window.projectsMoved=false;" +
  "['wheel','touchstart','keydown','pointerdown'].forEach(function(t){" +
  "addEventListener(t,function(){window.projectsMoved=true},{capture:true,passive:true,once:true})})";

/**
 * The top picks are made here, on the server, with their drawings. The client part gets the list
 * without drawing text, so that no drawing travels twice as a prop.
 */
export function Projects({ projects, n }: { projects: ProjectView[]; n?: string }) {
  if (!projects.length) return null;
  const picks = projects.filter((p) => p.featured);
  const widths = slots(picks.length);
  const data = projects.map((p) =>
    p.picture.type === "svg" ? { ...p, picture: { type: "later" } as const } : p,
  );

  return (
    <section id="projects">
      <script dangerouslySetInnerHTML={{ __html: NOTE_MOVES }} />
      <ArtMotion>
        <div className="wrap">
          <header className="head rise">
            <p className="label">
              <span>
                <b>{n}</b>Projects
              </span>
              <i />
            </p>
            <h2>
              <TextEffect kind="wipe">Featured work</TextEffect>
            </h2>
          </header>
          <ProjectsBrowser projects={data}>
            {picks.length > 0 && (
              <div className="picks">
                {picks.map((p, i) => (
                  <PickCard key={p.id} project={p} width={widths[i]!} />
                ))}
              </div>
            )}
          </ProjectsBrowser>
        </div>
      </ArtMotion>
    </section>
  );
}

export default Projects;
