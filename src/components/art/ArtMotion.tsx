"use client";

import { useRef, type ReactNode } from "react";
import { useLiquid } from "@/hooks/useLiquid";

const MODAL = 'dialog[open], [role="dialog"][data-state="open"]';
/** How long the page has to rest before the next picture starts. */
const REST_MS = 220;

/**
 * Pictures (".art") live one at a time while the page rests, or the one under the mouse. Service
 * drawings (".sv") all run while they are in view.
 */
function start(root: HTMLElement): () => void {
  const inView = new Set<Element>();
  const seen = new Set<Element>();
  let playing: Element | null = null;
  let hovered: Element | null = null;
  let loop: number | undefined;
  let rest: number | undefined;

  const wake = (ms = REST_MS) => {
    clearTimeout(rest);
    rest = window.setTimeout(next, ms);
  };

  function stop() {
    clearTimeout(loop);
    playing?.classList.remove("play");
    playing = null;
  }

  function play(art: Element) {
    // A cover, a plain tile and an empty box have nothing to move.
    const svg = art.querySelector(":scope > svg");
    if (art === playing || !svg) return;
    stop();
    playing = art;
    art.classList.add("play");
    const length = (Number(svg.getAttribute("data-loop")) || 4.4) * 1000;
    loop = window.setTimeout(() => {
      stop();
      seen.add(art);
      // A moment without the class, or the browser does not start the animation again.
      if (art !== hovered) next();
      else loop = window.setTimeout(() => (art === hovered ? play(art) : next()), 50);
    }, length);
  }

  function next() {
    if (playing || document.hidden) return;
    const modal = document.querySelector(MODAL);
    // Behind an open dialog the page stands still. Look again later.
    if (modal && !modal.contains(root)) return wake(1000);
    let best: Element | null = null;
    let near = Infinity;
    for (const art of inView) {
      if (seen.has(art) || !art.querySelector(":scope > svg")) continue;
      const box = art.getBoundingClientRect();
      const far = Math.abs((box.top + box.bottom - window.innerHeight) / 2) + box.left * 0.15;
      if (far < near) [best, near] = [art, far];
    }
    if (best) play(best);
  }

  const pictures = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) inView.add(target);
        else {
          inView.delete(target);
          seen.delete(target);
          if (target === playing) stop();
        }
      }
      wake();
    },
    { threshold: 0.6 },
  );
  const drawings = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        target.classList.toggle("play", isIntersecting);
    },
    { threshold: 0.3 },
  );
  const scan = () => {
    root.querySelectorAll(".art").forEach((art) => pictures.observe(art));
    root.querySelectorAll(".sv").forEach((drawing) => drawings.observe(drawing));
  };
  const changes = new MutationObserver(() => {
    scan();
    wake();
  });

  /** The picture of the card ([data-card]) or of the box under the mouse. */
  const pictureAt = (target: EventTarget | null) => {
    const el = target as Element | null;
    const art =
      el?.closest?.("[data-card]")?.querySelector(".art") ?? el?.closest?.(".art") ?? null;
    return art && root.contains(art) ? art : null;
  };
  const over = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const art = pictureAt(event.target);
    if (art === hovered) return;
    hovered = art;
    if (art) play(art);
  };
  const out = (event: PointerEvent) => {
    if (pictureAt(event.relatedTarget) !== hovered) hovered = null;
  };
  const moved = () => wake();

  scan();
  changes.observe(root, { childList: true, subtree: true });
  root.addEventListener("pointerover", over);
  root.addEventListener("pointerout", out);
  window.addEventListener("scroll", moved, { passive: true });
  document.addEventListener("visibilitychange", moved);

  return () => {
    changes.disconnect();
    pictures.disconnect();
    drawings.disconnect();
    root.removeEventListener("pointerover", over);
    root.removeEventListener("pointerout", out);
    window.removeEventListener("scroll", moved);
    document.removeEventListener("visibilitychange", moved);
    clearTimeout(rest);
    stop();
    root.querySelectorAll(".sv").forEach((drawing) => drawing.classList.remove("play"));
  };
}

/** Wraps a part of the page. It adds no box of its own. */
export default function ArtMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLiquid(ref, start);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
