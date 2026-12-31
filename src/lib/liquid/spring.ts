export type Spring = { at: number; goal: number; v: number };

export const spring = (at = 0): Spring => ({ at, goal: at, v: 0 });

/** A critically damped spring: no overshoot, the same at every frame rate. True when it rests. */
export function settle(s: Spring, pull: number, dt: number, near = 0.1): boolean {
  const d = s.at - s.goal;
  const c = s.v + pull * d;
  const e = Math.exp(-pull * dt);
  s.at = s.goal + (d + c * dt) * e;
  s.v = (s.v - pull * c * dt) * e;
  if (Math.abs(s.at - s.goal) >= near || Math.abs(s.v) >= near * 20) return false;
  s.at = s.goal;
  s.v = 0;
  return true;
}
