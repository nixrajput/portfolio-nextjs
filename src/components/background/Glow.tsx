"use client";

import { useEffect, useRef } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { isLive, onMotion } from "@/lib/look";
import { run, stop } from "@/lib/liquid/clock";
import { settle, spring } from "@/lib/liquid/spring";
import "@/styles/glow.css";

const { min, max, sin, cos, exp } = Math;
const f = (value: number) => value.toFixed(1);

// Radius, two speeds and the middle of each disc.
const BLOBS = [
  [0.42, 0.1, 0.42, 0.25, 0.25],
  [0.38, 0.08, 0.48, 0.75, 0.4],
  [0.34, 0.12, 0.4, 0.5, 0.8],
];

/** The discs drift, and the fourth follows the mouse. */
function drift(glow: HTMLElement): () => void {
  const root = document.documentElement;
  const discs = Array.from(glow.children) as HTMLElement[];
  let W = root.clientWidth;
  let H = innerHeight;
  const P = { x: W / 2, y: H * 0.42, tx: W / 2, ty: H * 0.42, on: -1e9 };
  let clock = 0;

  const task = (dt: number) => {
    // The open menu, or the drop of section 2, covers the page.
    if (root.matches(".locked, .covered")) return true;
    clock += dt;
    const m = max(W, H) / 320;
    const idle = performance.now() - P.on > 3500;
    if (idle) {
      P.tx = W * (0.5 + 0.46 * sin(clock * 0.31));
      P.ty = H * (0.5 + 0.44 * cos(clock * 0.23));
    }
    const k = 1 - exp(-dt * (idle ? 1.8 : 5.6));
    P.x += (P.tx - P.x) * k;
    P.y += (P.ty - P.y) * k;
    BLOBS.forEach(([r, sp, sw, ox, oy], i) => {
      const x = (ox + cos(clock * sp + i * 2.1) * sw) * 0.45 * W + P.x * 0.55;
      const y = (oy + sin(clock * sp * 0.9 + i * 2.1) * sw) * 0.45 * H + P.y * 0.55;
      discs[i].style.transform = `translate(${f(x)}px,${f(y)}px) scale(${r * m})`;
    });
    discs[3].style.transform = `translate(${f(P.x)}px,${f(P.y)}px) scale(${min(0.82, m * 0.28)})`;
    return true;
  };

  const move = (e: PointerEvent) => {
    P.tx = e.clientX;
    P.ty = e.clientY;
    P.on = performance.now();
  };
  const size = () => {
    W = root.clientWidth;
    H = innerHeight;
  };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("resize", size, { passive: true });
  run(task);
  return () => {
    stop(task);
    removeEventListener("pointermove", move);
    removeEventListener("resize", size);
    for (const disc of discs) disc.removeAttribute("style");
  };
}

/** A drop of light that follows the mouse in every ".lit", for the whole page. */
function lights(): () => void {
  const made = new WeakMap<Element, HTMLElement>();
  const x = spring();
  const y = spring();
  let host: Element | null = null;
  let light: HTMLElement | null = null;

  const task = (dt: number) => {
    if (!light) return false;
    const a = settle(x, 20, dt);
    const b = settle(y, 20, dt);
    light.style.transform = `translate(${f(x.at)}px,${f(y.at)}px)`;
    return !(a && b);
  };
  const out = () => {
    light?.classList.remove("on");
    host = light = null;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !isLive()) return;
    const next = (e.target as Element).closest?.(".lit") ?? null;
    if (!next) return out();
    const box = next.getBoundingClientRect();
    const gx = e.clientX - box.left - next.clientLeft;
    const gy = e.clientY - box.top - next.clientTop;
    if (next !== host) {
      out();
      host = next;
      light = made.get(next) ?? null;
      // React may have thrown it away with the old content.
      if (!light?.isConnected) {
        light = Object.assign(document.createElement("i"), { className: "lit-light" });
        next.prepend(light);
        made.set(next, light);
      }
      x.at = gx;
      y.at = gy;
      x.v = y.v = 0;
      light.style.transform = `translate(${f(gx)}px,${f(gy)}px)`;
      // The place has to count before the light fades in.
      void light.offsetWidth;
      light.classList.add("on");
    }
    x.goal = gx;
    y.goal = gy;
    run(task);
  };

  const root = document.documentElement;
  document.addEventListener("pointermove", move, { passive: true });
  root.addEventListener("pointerleave", out);
  const off = onMotion(() => !isLive() && out());
  return () => {
    off();
    stop(task);
    document.removeEventListener("pointermove", move);
    root.removeEventListener("pointerleave", out);
    out();
  };
}

/** The liquid of ".wet" comes in and goes out where the mouse does. */
function liquidEntry(): () => void {
  const crossed = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    let el = (e.target as Element).closest?.<HTMLElement>(".wet") ?? null;
    for (; el; el = el.parentElement?.closest<HTMLElement>(".wet") ?? null) {
      if (el.contains(e.relatedTarget as Node | null)) continue;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--ex", `${f(min(box.width, max(0, e.clientX - box.left)))}px`);
      el.style.setProperty("--ey", `${f(min(box.height, max(0, e.clientY - box.top)))}px`);
    }
  };
  document.addEventListener("pointerover", crossed, { passive: true });
  document.addEventListener("pointerout", crossed, { passive: true });
  return () => {
    document.removeEventListener("pointerover", crossed);
    document.removeEventListener("pointerout", crossed);
  };
}

/**
 * The one watcher of ".rise". It adds "wait" only to what is still below the screen, so nothing is
 * hidden before this script runs, and takes it off when the element comes in.
 */
function rises(): () => void {
  const known = new WeakSet<Element>();
  const show = (el: Element) => {
    el.classList.remove("wait");
    seen.unobserve(el);
  };
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) show(e.target);
    },
    { rootMargin: "0px 0px -7% 0px" },
  );
  const take = (found: Element[]) => {
    const fresh = found.filter((el) => !known.has(el));
    for (const el of fresh) known.add(el);
    if (!isLive()) return;
    // All reads first, then all writes.
    const below = fresh.filter((el) => el.getBoundingClientRect().top >= innerHeight);
    for (const el of below) {
      el.classList.add("wait");
      seen.observe(el);
    }
  };
  take(Array.from(document.querySelectorAll(".rise")));
  // Sections that load later and pages of a client navigation arrive here.
  const later = new MutationObserver((records) => {
    const found: Element[] = [];
    for (const record of records)
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(".rise")) found.push(node);
        found.push(...node.querySelectorAll(".rise"));
      }
    if (found.length) take(found);
  });
  later.observe(document.body, { childList: true, subtree: true });
  const showAll = () => document.querySelectorAll(".rise.wait").forEach(show);
  const off = onMotion(() => !isLive() && showAll());
  // The observer sends nothing for what a jump passes in one step, and at the end of the page
  // the last element can lie in the strip that the observer leaves out.
  const scrolled = () => {
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) return showAll();
    const waiting = Array.from(document.querySelectorAll(".rise.wait"));
    waiting.filter((el) => el.getBoundingClientRect().bottom < 0).forEach(show);
  };
  addEventListener("scroll", scrolled, { passive: true });
  return () => {
    off();
    removeEventListener("scroll", scrolled);
    later.disconnect();
    seen.disconnect();
    document.querySelectorAll(".rise.wait").forEach((el) => el.classList.remove("wait"));
  };
}

/** The glow behind the page, and the effects that follow the mouse and the scroll everywhere. */
export function Glow() {
  const ref = useRef<HTMLDivElement>(null);
  useLiquid(ref, drift);

  useEffect(() => {
    const ends = [lights(), liquidEntry(), rises()];
    const glow = ref.current!;
    const low = () => glow.classList.toggle("low", scrollY > innerHeight * 0.7);
    low();
    addEventListener("scroll", low, { passive: true });
    return () => {
      removeEventListener("scroll", low);
      ends.forEach((end) => end());
    };
  }, []);

  return (
    <div ref={ref} id="glow" className="glow" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
