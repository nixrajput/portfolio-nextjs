import { isLive } from "@/lib/look";
import { blob } from "./outline";

const { max, min, sin, hypot, PI } = Math;
const f = (value: number) => value.toFixed(1);
const TIME = 620;
const STEPS = 26;

/**
 * Lets a change of the page spread from (x, y) as a drop. "change" must change the DOM before it
 * returns. Without motion, or in a browser without view transitions, it just runs.
 */
export function spreadFrom(x: number, y: number, change: () => void): void {
  if (!isLive() || !document.startViewTransition) return change();
  const root = document.documentElement;
  const W = root.clientWidth;
  const H = innerHeight;
  const transition = document.startViewTransition(change);
  const full = hypot(max(x, W - x), max(y, H - y)) / 0.9 + 60;
  const frames = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const r = full * (t < 0.5 ? 2.4 * t * t * (1.25 - 0.5 * t) : 1 - (1 - t) ** 2.2 * 1.84);
    const points = blob(x, y, max(0, r), {
      n: 120,
      spin: t * 2,
      ph: t * 5,
      wave: min(0.09 * r, 54) * sin(PI * t),
    });
    return `polygon(${points.map((p) => `${f(p[0])}px ${f(p[1])}px`).join()})`;
  });
  transition.ready
    .then(() =>
      root.animate(
        { clipPath: frames },
        { duration: TIME, easing: "linear", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    // A later transition skips this one. The change itself has happened.
    .catch(() => {});
}
