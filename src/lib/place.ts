/*
 * The place of the visitor after a reload or a step back: what a section had folded or chosen, and
 * the way back to the old scroll position.
 */

import { PREVIEW_PATH } from "@/lib/preview-page";

/* In <head> (app/layout.tsx), long before the bundles: who moves while they load stays there. */
export const NOTE_MOVES =
  "window.moved=false;" +
  "['wheel','touchstart','keydown','pointerdown'].forEach(function(t){" +
  "addEventListener(t,function(){window.moved=true},{capture:true,passive:true,once:true})})";

declare global {
  interface Window {
    /** Set by NOTE_MOVES: the visitor has scrolled, touched or used a key. */
    moved?: boolean;
  }
}

// The preview stands in a frame of the admin panel and shares the sessionStorage of its tab.
const inPreview = () => location.pathname === PREVIEW_PATH;

/** True when the browser itself puts the visitor back: on a reload and on a step back. */
export function returned(): boolean {
  if (inPreview()) return false;
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (entry?.type !== "reload" && entry?.type !== "back_forward") return false;
  // Without keys, only the path tells a later visit inside this document from the return that made it.
  return !!window.navigation || new URL(entry.name).pathname === location.pathname;
}

/**
 * One item of sessionStorage for each history entry. A reload and a step back keep the key of the
 * entry, a later visit gets a key of its own. An older browser has no keys and shares one item.
 */
const slot = (name: string) => `${name} ${window.navigation?.currentEntry?.key ?? ""}`;

/** What keep() stored for this history entry, on a reload or a step back only. */
export function kept<T>(name: string): T | null {
  if (!returned()) return null;
  try {
    return JSON.parse(sessionStorage.getItem(slot(name)) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export function keep(name: string, value: object) {
  if (inPreview()) return;
  try {
    sessionStorage.setItem(slot(name), JSON.stringify(value));
  } catch {
    // Storage is blocked: each load then counts as a new visit.
  }
}

/**
 * To the kept place, not to window.scrollY: html scrolls smoothly, so the browser may still be on
 * its way there. The jump ends that scroll. The second one takes back what its last step still added.
 */
export function jumpBack(top: number) {
  const jump = () => {
    if (!window.moved) window.scrollTo({ top, behavior: "instant" });
  };
  jump();
  requestAnimationFrame(() => requestAnimationFrame(jump));
}
