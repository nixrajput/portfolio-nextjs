import { useEffect } from "react";

/** Unsaved text of the admin panel, for this tab. The key names one record and no other. */
const nameOf = (key: string) => `admin-draft:${key}`;

/** The entries of "now" that "base" does not have. */
const changesOf = (now: object, base: object) => {
  const old = new Map(Object.entries(base).map(([name, value]) => [name, JSON.stringify(value)]));
  return Object.entries(now).filter(([name, value]) => JSON.stringify(value) !== old.get(name));
};

/** What was typed and is not in "base", or null. */
export function kept<T extends object>(key: string, base: T): Partial<T> | null {
  try {
    const text = sessionStorage.getItem(nameOf(key));
    const typed = changesOf(JSON.parse(text ?? "{}"), base);
    return typed.length ? (Object.fromEntries(typed) as Partial<T>) : null;
  } catch {
    return null;
  }
}

export function forget(key: string): void {
  try {
    sessionStorage.removeItem(nameOf(key));
  } catch {
    // A browser that blocks storage keeps nothing. The forms work without it.
  }
}

/**
 * Keeps the typed text until it is the same as "base", because nothing can stop the back button.
 * Only the changed fields, so that newer values of the server stand when it comes back.
 */
export function useKeep<T extends object>(key: string, now: T, base: T): void {
  const typed = JSON.stringify(Object.fromEntries(changesOf(now, base)));
  useEffect(() => {
    if (typed === "{}") return forget(key);
    try {
      sessionStorage.setItem(nameOf(key), typed);
    } catch {
      // As above.
    }
  }, [key, typed]);
}
