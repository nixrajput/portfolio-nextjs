import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
const getSnapshot = () => window.matchMedia(QUERY).matches;
const getServerSnapshot = () => false;

/**
 * Tracks the user's `prefers-reduced-motion` setting. The canonical hook for
 * gating animations across v2 components.
 */
export function useReducedMotion(): boolean {
  // The server snapshot is also used for hydration, so the first browser render matches.
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
