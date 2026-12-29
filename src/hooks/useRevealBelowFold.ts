import { useEffect, useRef } from "react";
import { inView, useAnimationControls, type Variants } from "framer-motion";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 24, transition: { duration: 0 } },
  visible: { opacity: 1, y: 0 },
};

/**
 * For a motion element with `hidden` and `visible` variants. The server HTML shows it; only an
 * element still below the screen at mount is hidden, then animated in when it comes into view.
 */
export function useRevealBelowFold<T extends Element>(
  options: Parameters<typeof inView>[2],
  onEnter?: () => void,
  onRevealed?: () => void,
) {
  const ref = useRef<T>(null);
  const controls = useAnimationControls();
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The preference arrives one render after hydration, so undo a hide from the first pass.
    if (reduce) {
      controls.stop();
      controls.set("visible");
      return;
    }
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    // Not controls.set(): it creates the values without rendering them (framer-motion 14).
    controls.start("hidden");
    return inView(
      el,
      () => {
        onEnter?.();
        controls.start("visible").then(onRevealed);
      },
      options,
    );
    // Callers pass literals: re-running on their identity would hide the element again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, controls]);

  return { ref, controls };
}
