export type Point = [number, number];

export type BlobOptions = {
  tail?: number;
  dir?: number;
  sx?: number;
  sy?: number;
  spin?: number;
  wave?: number;
  ph?: number;
  n?: number;
};

const { cos, sin, exp, min, PI } = Math;

/** The outline of a drop as points. It is never a plain circle, and "wave" is the living part. */
export function blob(
  x: number,
  y: number,
  r: number,
  { tail = 0, dir = 0, sx = 1, sy = 1, spin = 0, wave = 0, ph = 0, n = 72 }: BlobOptions = {},
): Point[] {
  const out: Point[] = [];
  const c = cos(dir);
  const s = sin(dir);
  const soft = 1 - tail;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI;
    const tip = tail && 1.75 * tail * exp(-min(a, 2 * PI - a) / 0.29);
    const still = 0.055 * sin(2 * a + 0.6 + spin) + 0.035 * sin(3 * a + 1.9 - spin * 1.3);
    const living =
      0.5 * sin(4 * a + ph) + 0.32 * sin(5 * a - ph * 1.4) + 0.18 * sin(7 * a + ph * 0.8);
    const radius = r * (1 + tip + soft * still) + wave * living;
    const px = sin(a) * radius * sx;
    const py = -cos(a) * radius * sy;
    out.push([x + px * c + py * s, y - px * s + py * c]);
  }
  return out;
}

/** Path data of a smooth closed line through the middles of the points, moved down by dy. */
export function pathOf(points: Point[], dy = 0): string {
  const l = points.length;
  const f = (value: number) => value.toFixed(1);
  const middle = (i: number) => {
    const a = points[i % l];
    const b = points[(i + 1) % l];
    return `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2 + dy)}`;
  };
  let d = `M${middle(l - 1)}`;
  for (let i = 0; i < l; i++) d += `Q${f(points[i][0])} ${f(points[i][1] + dy)} ${middle(i)}`;
  return `${d}Z`;
}

/** The convex skin round the points. */
export function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const h: Point[] = [];
    for (const c of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], c) <= 0) h.pop();
      h.push(c);
    }
    h.pop();
    return h;
  };
  return half(sorted).concat(half([...sorted].reverse()));
}
