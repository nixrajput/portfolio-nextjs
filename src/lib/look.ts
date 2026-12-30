export const MOTION_STORAGE_KEY = "motion";

const REDUCE = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();
// The choice, when the browser refused to store it.
let unsaved: string | null = null;

export const isLive = (): boolean => document.documentElement.classList.contains("live");

function saved(): string | null {
  if (unsaved) return unsaved;
  try {
    return localStorage.getItem(MOTION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setMotion(on: boolean): void {
  document.documentElement.classList.toggle("live", on);
  const choice = on ? "on" : "off";
  try {
    localStorage.setItem(MOTION_STORAGE_KEY, choice);
    unsaved = null;
  } catch {
    unsaved = choice;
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
