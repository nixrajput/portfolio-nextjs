import { useEffect, type RefObject } from "react";
import { isLive, onMotion } from "@/lib/look";

/** Runs start while motion is on, and its cleanup after. Keep start stable, or it restarts. */
export function useLiquid<T extends HTMLElement>(
  ref: RefObject<T | null>,
  start: (el: T) => () => void,
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let end: (() => void) | undefined;
    const apply = () => {
      if (isLive()) end ??= start(el);
      else {
        end?.();
        end = undefined;
      }
    };
    apply();
    const off = onMotion(apply);
    return () => {
      off();
      end?.();
    };
  }, [ref, start]);
}
