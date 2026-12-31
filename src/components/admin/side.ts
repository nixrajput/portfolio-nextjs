import { useSyncExternalStore } from "react";
import { SIDE_KEY } from "./side-script";

const listeners = new Set<() => void>();

/** True while the sidebar is collapsed. */
export const useSlim = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => document.documentElement.dataset.side === "slim",
    () => false,
  );

export function setSlim(slim: boolean): void {
  if (slim) document.documentElement.dataset.side = "slim";
  else delete document.documentElement.dataset.side;
  try {
    localStorage.setItem(SIDE_KEY, slim ? "1" : "0");
  } catch {
    // The choice holds until the next load.
  }
  listeners.forEach((listener) => listener());
}
