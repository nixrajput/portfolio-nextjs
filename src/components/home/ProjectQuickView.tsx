"use client";

import { useCallback, useRef } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { ExternalLink, X } from "lucide-react";
import ArtMotion from "@/components/art/ArtMotion";
import ProjectArt from "@/components/art/ProjectArt";
import { GithubIcon } from "@/components/brand/BrandIcons";
import type { Picture } from "@/lib/art/kind";
import type { ProjectView } from "@/lib/projects";
import { codeUrl, Counts, EXTERNAL, Tags } from "./PickCard";
import { fly } from "./ProjectsMotion";

export type QuickView = { project: ProjectView; card: HTMLElement; picture: Picture };

/** One dialog for the whole section. It stays open until the card has taken it back. */
export function ProjectQuickView({
  view,
  onClosed,
}: {
  view: QuickView | null;
  onClosed: () => void;
}) {
  const flight = useRef<ReturnType<typeof fly>>(null);
  const opener = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const card = view?.card;

  const start = useCallback(
    (box: HTMLDivElement | null) => {
      if (!box || !card) return;
      opener.current = card;
      const made = fly(box, card, onClosed);
      flight.current = made;
      return () => made.off();
    },
    [card, onClosed],
  );

  const project = view?.project;
  // The excerpt only earns its space when it says something the description did not.
  const excerpt =
    project?.readmeExcerpt &&
    !project.description?.startsWith(project.readmeExcerpt.slice(0, 40)) &&
    project.readmeExcerpt;

  return (
    <Dialog.Root open={view !== null} onOpenChange={(open) => !open && flight.current?.close()}>
      {view && project && (
        <Dialog.Portal>
          <Dialog.Content
            className="quick"
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              panel.current?.focus({ preventScroll: true });
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const from = opener.current;
              // A row can fold away behind the dialog, for example when a phone is turned.
              if (from?.hidden)
                from.closest("section")?.querySelector<HTMLElement>(".more button")?.focus();
              else from?.querySelector<HTMLElement>(".view")?.focus({ preventScroll: true });
            }}
            onKeyDown={(event) => {
              // Radix leaves Tab with the Option key alone, and Safari moves between links with it.
              if (event.key !== "Tab" || !event.altKey) return;
              const stops = panel.current!.querySelectorAll<HTMLElement>("a, button");
              const ends = [stops[0]!, stops[stops.length - 1]!];
              const [to, from] = event.shiftKey ? [ends[1]!, ends[0]!] : ends;
              if (document.activeElement !== from) return;
              event.preventDefault();
              to!.focus();
            }}
            onClick={(event) => {
              const target = event.target as Element;
              if (!panel.current?.contains(target) || target.closest(".shut"))
                flight.current?.close();
            }}
          >
            <div ref={start} className="contents">
              <div className="scrim" />
              <div className="sheet">
                <div className="twin" aria-hidden="true" inert />
                <div ref={panel} className="panel" tabIndex={-1}>
                  <button type="button" className="shut wet" aria-label="Close">
                    <X className="i" aria-hidden />
                  </button>
                  <ArtMotion>
                    <ProjectArt
                      picture={view.picture}
                      title={project.title}
                      language={project.language}
                      sizes="(max-width: 704px) 100vw, 680px"
                    />
                  </ArtMotion>
                  <div className="body">
                    <Dialog.Title asChild>
                      <h3>{project.title}</h3>
                    </Dialog.Title>
                    <Counts project={project} />
                    {project.description && <p>{project.description}</p>}
                    {project.screenshots.length > 0 && (
                      <div className="shots">
                        {project.screenshots.map((src) => (
                          <Image
                            key={src}
                            src={src}
                            alt={`Screenshot of ${project.title}`}
                            width={352}
                            height={220}
                          />
                        ))}
                      </div>
                    )}
                    {excerpt && (
                      <>
                        <h4>From the README</h4>
                        <p className="note">{excerpt}</p>
                      </>
                    )}
                    <Tags project={project} />
                    <div className="acts">
                      <a className="btn wet secondary sm" href={codeUrl(project)} {...EXTERNAL}>
                        <GithubIcon className="size-[1em] flex-none" />
                        View code
                      </a>
                      {project.homepage && (
                        <a className="btn lit primary sm" href={project.homepage} {...EXTERNAL}>
                          <ExternalLink className="i" aria-hidden />
                          Live site
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
