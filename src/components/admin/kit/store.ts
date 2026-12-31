import { useSyncExternalStore } from "react";

/** One value that every part of the admin panel can set, and that one outlet shows. */
export function store<T>(first: T) {
  let value = first;
  const listeners = new Set<() => void>();
  const listen = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((listener) => listener());
    },
    use: () =>
      useSyncExternalStore(
        listen,
        () => value,
        () => first,
      ),
  };
}
