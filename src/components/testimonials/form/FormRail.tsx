"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** How far each part is: the first three answers, the text, and a photo or a link. */
export type Progress = { about: number; words: boolean; typed: number; extra: boolean };

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The three parts of the form on the tube of "Experience", which fills with every answer. The
 * children are the fields of the three parts.
 */
export function FormRail({
  progress: { about, words, typed, extra },
  inert,
  children,
}: {
  progress: Progress;
  inert: boolean;
  children: ReactNode[];
}) {
  const list = useRef<HTMLOListElement>(null);
  const one = about === 1;
  const full = [one, one && words, one && words && extra];

  useEffect(() => {
    const steps = list.current!;
    const fill = steps.querySelector<HTMLElement>(".steps-tube i")!;
    const paint = () => {
      const beads = steps.querySelectorAll<HTMLElement>(":scope > .step");
      // 14px: the middle of a bead from the top of its step.
      const second = beads[1].offsetTop + 14;
      const third = beads[2].offsetTop + 14;
      const height = fill.parentElement!.offsetHeight;
      if (!height) return;
      const to = !one
        ? mix(0, second, about * 0.94)
        : words
          ? extra
            ? height
            : third
          : mix(second, third, clamp(typed) * 0.5);
      fill.style.transform = `translateY(${((clamp(to / height) - 1) * 100).toFixed(1)}%)`;
    };
    const eye = new ResizeObserver(paint);
    eye.observe(steps);
    paint();
    return () => eye.disconnect();
  }, [about, one, words, typed, extra]);

  return (
    <ol ref={list} className="steps" inert={inert}>
      <li className="steps-tube" aria-hidden>
        <i />
      </li>
      {children.map((child, i) => (
        <li key={i} className="step">
          <i className={full[i] ? "step-bead full" : "step-bead"} aria-hidden />
          {child}
        </li>
      ))}
    </ol>
  );
}
