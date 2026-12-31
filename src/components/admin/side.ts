import { useSyncExternalStore } from "react";

const KEY = "admin:sidebar-collapsed";

export const SIDE_SCRIPT = `try{if(localStorage.getItem('${KEY}')==='1')document.documentElement.dataset.side='slim'}catch(e){}`;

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
    localStorage.setItem(KEY, slim ? "1" : "0");
  } catch {
    // The choice holds until the next load.
  }
  listeners.forEach((listener) => listener());
}
