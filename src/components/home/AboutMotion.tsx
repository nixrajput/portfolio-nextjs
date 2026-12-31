"use client";

import { useCallback, useRef, type ReactNode } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import { followScroll } from "@/lib/liquid/follow";
import { pathOf, type Point } from "@/lib/liquid/outline";
import { settle, spring } from "@/lib/liquid/spring";

const { abs, min, max, sin, cos, exp, hypot, PI } = Math;
const clamp = (v: number, low = 0, high = 1) => min(high, max(low, v));
const f = (value: number) => value.toFixed(1);

/** A rounded square as a drop: three soft corners, one tip at the top right. */
export function skin(size: number, wave: number, phase: number) {
  const points: Point[] = [];
  const c = size / 2;
  const r = size / 2 - wave * 0.8 - 1;
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * 2 * PI;
    const x = sin(t);
    const y = -cos(t);
    const tip = t - PI / 4;
    const q =
      r * (abs(x) ** 3.7 + abs(y) ** 3.7) ** (-1 / 3.7) * (1 + 0.1 * exp((-tip * tip) / 0.025)) +
      wave *
        (0.5 * sin(3 * t + phase) +
          0.3 * sin(5 * t - phase * 1.3) +
          0.2 * sin(2 * t + phase * 0.7));
    points.push([c + x * q, c + y * q]);
  }
  return `path("${pathOf(points)}")`;
}

/** The bio inks in word by word as it scrolls up. */
function inkBio(bio: HTMLElement): () => void {
  const count = bio.querySelectorAll(".w").length;
  let first = true;
  const end = followScroll(bio, (top, height, screen, atEnd) => {
    if (first) {
      first = false;
      // Text that is on the screen at the start stays as it is.
      if (top < screen) return false;
      bio.classList.add("scrub");
    }
    // At the end of the page the last words cannot come higher, so they count as read.
    const read = atEnd ? 1 : clamp((screen * 0.86 - top) / (height + screen * 0.2));
    bio.style.setProperty("--p", (read * (count + 1)).toFixed(2));
  });
  return () => {
    end();
    bio.classList.remove("scrub");
    bio.style.removeProperty("--p");
  };
}

/** The portrait is a drop with a living edge. Its light and depth follow the mouse. */
function liveFace(face: HTMLElement): () => void {
  const [far, near, pic, shine, bead] = [".far", ".near", ".pic", ".shine", ".bead1"].map((name) =>
    face.querySelector<HTMLElement>(name)!,
  );
  const img = face.querySelector("img")!;
  const root = document.documentElement;
  const x = spring();
  const y = spring();
  // The light goes to the mouse, and wanders when the mouse rests.
  const P = { x: 0, y: 0, tx: 0, ty: 0, on: -1e9 };
  let size = 0;
  let width = 0;
  let left = 0;
  let top = 0;
  let last = 0;
  let clock = 0;
  let energy = 0;
  let phase = 0;
  let seen = false;
  let done = false;

  const paint = () => {
    const wave = size * (0.011 + 0.02 * energy);
    far.style.clipPath = skin(size, wave * 1.7, phase * 0.8 + 2);
    near.style.clipPath = pic.style.clipPath = skin(size, wave, phase);
    far.style.transform = `translate(${f(-x.at * 17)}px,${f(8 - y.at * 13)}px) rotate(${f(-4 - x.at * 2.5)}deg) scale(1.055)`;
    near.style.transform = `translate(${f(-x.at * 4)}px,${f(-y.at * 4)}px) scale(1.02)`;
    img.style.transform = `translate(${f(x.at * 7)}px,${f(y.at * 6)}px) scale(1.045)`;
    shine.style.transform = `translate(${f(size * (0.45 + x.at * 0.55))}px,${f(size * (0.37 + y.at * 0.5))}px)`;
    bead.style.transform = `translate(${f(-x.at * 30)}px,${f(-y.at * 22 + sin(phase) * size * 0.012)}px) scale(${(1 + 0.25 * energy).toFixed(3)})`;
  };

  const task = (dt: number) => {
    if (!seen || !size) return false;
    // Behind the full-size picture or a locked page it rests.
    if (face.dataset.covered || root.classList.contains("locked")) return true;
    const W = width;
    const H = window.innerHeight;
    clock += dt;
    const idle = performance.now() - P.on > 3500;
    if (idle) {
      P.tx = W * (0.5 + 0.46 * sin(clock * 0.31));
      P.ty = H * (0.5 + 0.44 * cos(clock * 0.23));
    }
    const k = 1 - exp(-dt * (idle ? 1.8 : 5.6));
    P.x += (P.tx - P.x) * k;
    P.y += (P.ty - P.y) * k;
    const cx = left + size / 2;
    const cy = top + size / 2;
    x.goal = clamp((P.x - cx) / (W * 0.45), -1, 1);
    y.goal = clamp((P.y - cy) / (H * 0.5), -1, 1);
    settle(x, 7, dt, 0.001);
    settle(y, 7, dt, 0.001);
    // Scrolling and a near mouse stir the edge.
    const want = clamp(
      (abs(top - last) / H / dt) * 0.5 + clamp(1 - hypot(P.x - cx, P.y - cy) / size) * 0.45,
    );
    last = top;
    energy += (want - energy) * (1 - exp(-dt * (want > energy ? 9 : 1.6)));
    phase += dt * (0.75 + 3.2 * energy);
    paint();
    return true;
  };

  const move = (e: PointerEvent) => {
    P.tx = e.clientX;
    P.ty = e.clientY;
    P.on = performance.now();
  };
  addEventListener("pointermove", move, { passive: true });
  const end = followScroll(
    face,
    (now) => {
      top = now;
    },
    () => {
      width = root.clientWidth;
      left = face.getBoundingClientRect().left;
      size = face.offsetWidth;
      if (seen) run(task);
    },
  );
  const view = new IntersectionObserver((entries) => {
    if (done) return;
    seen = entries[entries.length - 1].isIntersecting;
    if (seen) {
      last = top;
      run(task);
    }
  });
  view.observe(face);
  return () => {
    done = true;
    view.disconnect();
    end();
    stop(task);
    removeEventListener("pointermove", move);
    for (const el of [far, near, pic, shine, bead, img]) {
      el.style.removeProperty("clip-path");
      el.style.removeProperty("transform");
    }
  };
}

export function AboutMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useCallback((box: HTMLDivElement) => {
    const bio = box.querySelector<HTMLElement>(".bio");
    const face = box.querySelector<HTMLElement>(".face button");
    const ends = [bio && inkBio(bio), face && liveFace(face)];
    return () => ends.forEach((end) => end?.());
  }, []);
  useLiquid(ref, start);

  return (
    <div ref={ref} className="about">
      {children}
    </div>
  );
}
