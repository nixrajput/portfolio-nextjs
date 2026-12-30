export const MOTION_STORAGE_KEY = "motion";

const REDUCE = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();

export const isLive = (): boolean => document.documentElement.classList.contains("live");

function saved(): string | null {
  try {
    return localStorage.getItem(MOTION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setMotion(on: boolean): void {
  document.documentElement.classList.toggle("live", on);
  try {
    localStorage.setItem(MOTION_STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Private browsing can reject writes; the choice still applies for this page.
  }
  listeners.forEach((listener) => listener());
}

/** Hears a change of the choice, and of the system setting while nothing is saved. */
export function onMotion(listener: () => void): () => void {
  const calm = window.matchMedia(REDUCE);
  const follow = () => {
    if (saved() !== null) return;
    document.documentElement.classList.toggle("live", !calm.matches);
    listener();
  };
  listeners.add(listener);
  calm.addEventListener("change", follow);
  return () => {
    listeners.delete(listener);
    calm.removeEventListener("change", follow);
  };
}
