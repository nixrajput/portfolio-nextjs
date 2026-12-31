"use client";

import { useEffect } from "react";
import { returned } from "@/lib/place";

/**
 * The native hash jump fires before the page reaches its final height - lazy sections and
 * scroll-reveal growth keep pushing the target down - so a single scroll lands wrong. Polls
 * until the target's offset is stable across several ticks instead.
 *
 * After a reload or a step back the browser returns the visitor to their place, so this stays out.
 * It also stops as soon as the visitor moves (window.moved, lib/place.ts).
 */
export function HashScrollFix() {
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash.length < 2 || returned()) return;
    const id = decodeURIComponent(hash.slice(1));

    let lastTop = Number.NaN;
    let stableTicks = 0;
    let elapsed = 0;
    const STEP = 100;
    const MAX = 3000; // give up after 3s
    const STABLE_REQUIRED = 4; // ~400ms of no movement

    const tick = () => {
      if (window.moved) return clearInterval(timer);
      const el = document.getElementById(id);
      if (el) {
        // Not "auto": that is the smooth scroll of html, and WebKit stops half way on the next tick.
        el.scrollIntoView({ behavior: "instant", block: "start" });
        const top = Math.round(el.getBoundingClientRect().top);
        if (Math.abs(top - lastTop) < 2) stableTicks += 1;
        else stableTicks = 0;
        lastTop = top;
        if (stableTicks >= STABLE_REQUIRED) {
          clearInterval(timer);
          return;
        }
      }
      elapsed += STEP;
      if (elapsed >= MAX) clearInterval(timer);
    };

    let timer: ReturnType<typeof setInterval> | undefined;
    tick();
    if (!window.moved) timer = setInterval(tick, STEP);

    return () => clearInterval(timer);
  }, []);

  return null;
}
