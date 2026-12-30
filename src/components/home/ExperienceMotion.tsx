"use client";

import { useCallback, useRef, type ReactNode } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import { followScroll } from "@/lib/liquid/follow";
import { settle, spring } from "@/lib/liquid/spring";

/** The rail of the jobs: its tube fills with the scroll, and each job is flooded from its bead. */
export function ExperienceMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);

  const start = useCallback((rail: HTMLOListElement) => {
    const fill = rail.querySelector<HTMLElement>(".tube i")!;
    const jobs = Array.from(rail.querySelectorAll<HTMLElement>(".job"));
    const beads = jobs.map((job) => job.querySelector(".bead")!);
    const level = spring();
    let tops: number[] = [];
    let length = 1;

    const task = (dt: number) => {
      const rest = settle(level, 11, dt, 0.0005);
      const reach = level.at * length;
      fill.style.transform = `translateY(${((level.at - 1) * 100).toFixed(2)}%)`;
      beads.forEach((bead, i) => bead.classList.toggle("full", reach >= tops[i]));
      return !rest;
    };

    fill.style.transform = "translateY(-100%)";
    const end = followScroll(
      rail,
      (top, height, screen, atEnd) => {
        length = height - 6;
        // At the end of the page the last job cannot come higher, so the tube is full.
        level.goal = atEnd ? 1 : Math.min(1, Math.max(0, (screen * 0.62 - top - 6) / length));
        if (level.goal !== level.at) run(task);
      },
      () => (tops = jobs.map((job) => job.offsetTop + 4)),
    );
    return () => {
      end();
      stop(task);
      fill.style.removeProperty("transform");
      beads.forEach((bead) => bead.classList.remove("full"));
    };
  }, []);
  useLiquid(ref, start);

  return (
    <ol ref={ref} className="rail moving">
      <li className="tube" aria-hidden="true">
        <i />
      </li>
      {children}
    </ol>
  );
}
