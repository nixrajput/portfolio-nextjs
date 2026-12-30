"use client";

import { useRef, type ReactNode } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import { pathOf, type Point } from "@/lib/liquid/outline";

const { min, abs, sin, exp } = Math;
const STEPS = 26;

/** The surface of the liquid at the top of the section moves with the scroll. */
function start(section: HTMLElement): () => void {
  let width = 0;
  let height = 0;
  let screen = 0;
  let top = 0;
  let at = window.scrollY;
  let before = at;
  let energy = 0;
  let phase = 0.8;

  const paint = () => {
    const wave = 9 + 20 * energy;
    const points: Point[] = [
      [2 * width, height * 2],
      [-width, height * 2],
    ];
    for (let i = 0; i <= STEPS; i++) {
      const k = i / STEPS;
      const y =
        0.62 * sin(k * (5 + width / 420) + phase) + 0.38 * sin(k * (9 + width / 300) - phase * 1.4);
      points.push([k * (width + 120) - 60, 31 + wave * y]);
    }
    section.style.clipPath = `path("${pathOf(points)}")`;
  };

  const task = (dt: number) => {
    const want = min(1, (abs(at - before) / screen / dt) * 0.6);
    before = at;
    energy += (want - energy) * (1 - exp(-dt * (want > energy ? 10 : 1.3)));
    phase += dt * (0.4 + 4 * energy);
    paint();
    return energy > 0.01;
  };

  const scrolled = () => {
    at = window.scrollY;
    if (at + screen * 1.4 > top) run(task);
  };
  const measure = () => {
    width = document.documentElement.clientWidth;
    screen = window.innerHeight;
    const box = section.getBoundingClientRect();
    height = box.height;
    top = box.top + window.scrollY;
    paint();
  };

  // The body too: what grows above moves the section down.
  const sizes = new ResizeObserver(measure);
  sizes.observe(section);
  sizes.observe(document.body);
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", scrolled, { passive: true });
  measure();

  return () => {
    stop(task);
    sizes.disconnect();
    window.removeEventListener("resize", measure);
    window.removeEventListener("scroll", scrolled);
    section.style.clipPath = "";
  };
}

export default function ContactMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLiquid(ref, start);
  return (
    <section ref={ref} id="contact" className="mid-sec">
      {children}
    </section>
  );
}
