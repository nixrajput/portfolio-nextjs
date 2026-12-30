"use client";

import { useRef, type ReactNode } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import { settle, spring } from "@/lib/liquid/spring";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const f = (n: number) => n.toFixed(1);

/** The first screen drifts away as the page scrolls, and a light runs under the outlined name. */
function start(hero: HTMLElement) {
  const inner = hero.querySelector<HTMLElement>(".hero-in")!;
  const roles = hero.querySelector(".roles");
  const name = hero.querySelector<HTMLElement>(".hollow");
  // Two lights: x and y of a fast one, then of a slow one.
  const lamp = [spring(-400), spring(), spring(-400), spring()];
  let lampOn = false;
  let H = innerHeight;
  let shift = 0;
  let box = { left: 0, top: 0, width: 0, height: 0 };

  function measure() {
    H = innerHeight;
    if (!name) return;
    const { left, top, width, height } = name.getBoundingClientRect();
    box = { left, top: top + scrollY - shift, width, height };
  }

  function scrolled() {
    const y = scrollY;
    if (y < H * 1.2) {
      shift = y * 0.12;
      inner.style.transform = `translate3d(0,${f(shift)}px,0)`;
      inner.style.opacity = String(Number(f(clamp(1.15 - y / (H * 0.75)) * 10)) / 10);
    }
    roles?.classList.toggle("rest", y > H);
  }

  function shine(dt: number) {
    const rest = lamp.map((s, i) => settle(s, i < 2 ? 13 : 6, dt, 0.3)).every(Boolean);
    ["--x", "--y", "--u", "--v"].forEach((k, i) =>
      name!.style.setProperty(k, `${f(lamp[i].at)}px`),
    );
    return !rest;
  }

  function moved(e: PointerEvent) {
    if (!name || e.pointerType !== "mouse" || scrollY > H) return;
    const x = e.clientX - box.left;
    const y = e.clientY - (box.top - scrollY + shift);
    const far = x < -260 || x > box.width + 260 || y < -260 || y > box.height + 260;
    if (far && !lampOn) return;
    // Far away, the light leaves by the nearer side.
    const gx = far ? (x < box.width / 2 ? -400 : box.width + 400) : x;
    if (!lampOn)
      lamp.forEach((s, i) => (s.at = i % 2 ? y : x < box.width / 2 ? -300 : box.width + 300));
    lampOn = !far;
    [gx, y, gx, y].forEach((goal, i) => (lamp[i].goal = goal));
    run(shine);
  }

  const changed = () => {
    measure();
    scrolled();
  };
  addEventListener("scroll", scrolled, { passive: true });
  addEventListener("pointermove", moved, { passive: true });
  const eye = new ResizeObserver(changed);
  eye.observe(document.body);
  changed();

  return () => {
    removeEventListener("scroll", scrolled);
    removeEventListener("pointermove", moved);
    eye.disconnect();
    stop(shine);
    inner.removeAttribute("style");
    name?.removeAttribute("style");
    roles?.classList.remove("rest");
  };
}

export function HeroMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLiquid(ref, start);
  return (
    <section ref={ref} id="hero" className="hero">
      {children}
    </section>
  );
}
