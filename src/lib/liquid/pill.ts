import { isLive } from "@/lib/look";
import { run, stop } from "./clock";
import { hull, type Point } from "./outline";
import { settle, spring } from "./spring";

const { abs, min, max, cos, sin, hypot, PI } = Math;
const clamp = (value: number) => min(1, max(0, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const f = (value: number) => value.toFixed(1);

/** Left, top, right, bottom. */
type Edges = [number, number, number, number];

const ARC = Array.from({ length: 9 }, (_, i) => ((i / 8) * PI) / 2);

function corners([l, t, r, b]: Edges, rad: number, out: Point[]) {
  const centres = [
    [r - rad, b - rad, 0],
    [l + rad, b - rad, 1],
    [l + rad, t + rad, 2],
    [r - rad, t + rad, 3],
  ];
  for (const [x, y, q] of centres)
    for (const a of ARC)
      out.push([x + rad * cos(a + (q * PI) / 2), y + rad * sin(a + (q * PI) / 2)]);
}

/**
 * The liquid pill: a fast front and a slow back, and a skin round both. It lays a coloured copy
 * of the ".opt" children over the box and clips it to the wanted one. It also works with motion
 * off, then it jumps. Call off() and make a new one when the options change.
 */
export function pill(
  box: HTMLElement,
  wanted: () => Element | null,
  { dive = false, pull = 1 }: { dive?: boolean; pull?: number } = {},
): { go(jump?: boolean): void; off(): void } {
  const over = document.createElement("span");
  over.className = "pill";
  over.setAttribute("aria-hidden", "true");
  // The copied content keeps its ids and could hold a link.
  over.setAttribute("inert", "");
  // Spans, not clones: a copied link would be focusable inside aria-hidden.
  const options = box.querySelectorAll<HTMLElement>(":scope > .opt");
  for (const option of options) {
    const copy = document.createElement("span");
    copy.className = option.className;
    copy.style.cssText = option.style.cssText;
    copy.append(...Array.from(option.childNodes, (node) => node.cloneNode(true)));
    over.append(copy);
  }
  box.append(over);

  const front = [0, 0, 0, 0].map(() => spring());
  const back = [0, 0, 0, 0].map(() => spring());
  let round = 99;
  let size = [0, 0];
  let gone = false;

  const paint = (rest: boolean) => {
    const F = front.map((s) => s.at) as Edges;
    const B = back.map((s) => s.at);
    const w = F[2] - F[0];
    const h = F[3] - F[1];
    const rad = max(0, min(round, w / 2, h / 2) - 0.1);
    if (rest) {
      const inset = [F[1], size[0] - F[2], size[1] - F[3], F[0]].map((v) => `${f(v)}px`);
      over.style.clipPath = `inset(${inset.join(" ")} round ${f(rad)}px)`;
      return;
    }
    const far = hypot(F[0] + F[2] - B[0] - B[2], F[1] + F[3] - B[1] - B[3]) / 2;
    const s = (1 - 0.42 * clamp(far / (1.6 * h))) / 2;
    const x = (B[0] + B[2]) / 2;
    const y = (B[1] + B[3]) / 2;
    const bh = (B[3] - B[1]) * s;
    // To another row it goes as a small drop, so that it does not cover the words between.
    const slim = (width: number, v: number, k: number) =>
      dive ? mix(width, min(width, h * 1.05), clamp(abs(v) / (k * 12))) : width;
    const bw = slim(B[2] - B[0], back[1].v, 12.5) * s;
    const fw = slim(w, front[1].v, 25) / 2;
    const fx = (F[0] + F[2]) / 2;
    F[0] = fx - fw;
    F[2] = fx + fw;
    const points: Point[] = [];
    corners(F, rad, points);
    corners([x - bw, y - bh, x + bw, y + bh], max(0, min(round, bw, bh) - 0.1), points);
    const skin = hull(points).map((p) => `${f(p[0])}px ${f(p[1])}px`);
    over.style.clipPath = `polygon(${skin.join()})`;
  };

  const task = (dt: number) => {
    const a = front.map((s) => settle(s, 25 * pull, dt));
    const b = back.map((s) => settle(s, 12.5 * pull, dt));
    const rest = [...a, ...b].every(Boolean);
    paint(rest);
    return !rest;
  };

  const go = (jump?: boolean) => {
    const o = wanted();
    if (!(o instanceof HTMLElement) || !o.offsetWidth) {
      stop(task);
      over.style.clipPath = "inset(50%)";
      gone = true;
      return;
    }
    if (gone) {
      gone = false;
      jump = true;
    }
    const goal = [
      o.offsetLeft,
      o.offsetTop,
      o.offsetLeft + o.offsetWidth,
      o.offsetTop + o.offsetHeight,
    ];
    size = [box.clientWidth, box.clientHeight];
    round = parseFloat(getComputedStyle(o).borderTopLeftRadius) || 99;
    for (const edges of [front, back]) edges.forEach((s, i) => (s.goal = goal[i]));
    if (jump || !isLive()) {
      for (const s of [...front, ...back]) {
        s.at = s.goal;
        s.v = 0;
      }
      paint(true);
    } else run(task);
  };

  // A page that is left takes the box away, and its refs, before off() runs.
  const eye = new ResizeObserver(() => box.isConnected && go(true));
  // An option can change its size while the box keeps its own, for example when a font arrives.
  for (const el of [box, ...options]) eye.observe(el);

  return {
    go,
    off() {
      eye.disconnect();
      stop(task);
      over.remove();
    },
  };
}
