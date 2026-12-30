import { useId } from "react";
import type { SERVICE_DRAWINGS } from "@/lib/schemas";
import "@/styles/art.css";

// Six small living drawings, 200 x 104. art.css moves the parts with a class "sv-...".
const rect = (x: number, y: number, w: number, h: number, q: number, c = "d-panel", m = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" class="${c} ${m}"/>`;
const dot = (x: number, y: number, q: number, c = "d-fill", m = "") =>
  `<circle cx="${x}" cy="${y}" r="${q}" class="${c} ${m}"/>`;
const path = (d: string, c = "d-line", m = "") => `<path d="${d}" class="${c} ${m}"/>`;
const bar = (x: number, y: number, w: number, c = "d-bar", m = "") => rect(x, y, w, 5, 2.5, c, m);

const ROUTE = "M14 88C44 88 40 56 70 56S100 76 126 66 146 30 172 30";
const LOOP =
  "M100 52C82 26 66 14 44 14a38 38 0 0 0 0 76c22 0 38-12 56-38s34-38 56-38a38 38 0 0 1 0 76c-22 0-38-12-56-38z";
const SERVERS = "M128 19.5h26q14 0 14 14v24M128 52h40M128 85h26q14 0 14-14V52";
const JAR = "M120 18a34 10 0 0 1 68 0v68a34 10 0 0 1-68 0z";
const WAVE = "q8.5-6 17 0t17 0 17 0 17 0 17 0 17 0 17 0 17 0 17 0v80H52z";

/** The id keeps the clip paths of two copies on one page apart. */
const DRAWINGS: Record<(typeof SERVICE_DRAWINGS)[number], (id: string) => string> = {
  // One app on iOS and Android, a finger swipes to the next screen.
  mobile: (id) =>
    rect(8, 4, 54, 96, 13, "d-panel d-edge") +
    `<clipPath id="${id}c">${rect(13, 13, 44, 78, 7, "")}</clipPath>` +
    `<g clip-path="url(#${id}c)"><g class="sv-swipe">` +
    rect(13, 13, 44, 78, 0, "d-lite") +
    rect(19, 22, 32, 28, 6, "d-white") +
    bar(19, 58, 32, "d-white") +
    bar(19, 69, 22, "d-white") +
    rect(57, 13, 44, 78, 0, "d-fill") +
    dot(79, 38, 12, "d-on") +
    bar(63, 62, 32, "d-on") +
    bar(63, 73, 20, "d-on") +
    `</g></g>` +
    rect(78, 14, 54, 86, 9, "d-panel d-edge") +
    rect(83, 22, 44, 30, 5, "d-fill") +
    bar(83, 60, 44) +
    bar(83, 71, 30) +
    bar(83, 82, 38) +
    dot(37, 72, 7, "d-ring sv-tap"),
  // The same page finds its place on a wide and on a small screen.
  web: () =>
    rect(8, 6, 150, 92, 11, "d-panel d-edge") +
    path("M8 24h150") +
    dot(18, 15, 2.6, "d-dim") +
    dot(27, 15, 2.6, "d-dim") +
    dot(36, 15, 2.6, "d-dim") +
    rect(18, 33, 62, 24, 5, "d-fill", "sv-b1") +
    rect(86, 33, 62, 24, 5, "d-lite", "sv-b2") +
    rect(18, 63, 38, 26, 5, "d-soft", "sv-b3") +
    rect(62, 63, 38, 26, 5, "d-tint d-edge0", "sv-b4") +
    rect(106, 63, 42, 26, 5, "d-soft", "sv-b3"),
  // Three servers answer one after the other.
  backend: () =>
    [0, 1, 2]
      .map(
        (i) =>
          rect(8, 6 + i * 33, 120, 27, 8, "d-panel d-edge") +
          dot(22, 19.5 + i * 33, 4.5, "d-fill", `sv-l${i}`) +
          bar(34, 17 + i * 33, [46, 34, 40][i]!) +
          path(`M108 ${14 + i * 33}v11M116 ${14 + i * 33}v11`),
      )
      .join("") +
    path(SERVERS, "d-hose") +
    path(SERVERS, "d-flow", "sv-flow") +
    dot(178, 52, 13, "d-fill", "sv-hub"),
  // From an idea along the steps to the goal.
  strategy: () =>
    path(ROUTE, "d-hose") +
    path(ROUTE, "d-flow", "sv-flow") +
    dot(14, 88, 7, "d-panel d-edge") +
    dot(70, 56, 7, "d-panel d-edge") +
    dot(126, 66, 7, "d-panel d-edge") +
    path("M172 34V6l20 8-20 8", "d-line d-solid", "sv-flag") +
    dot(172, 34, 5),
  // Build, test, ship, watch, and again.
  devops: () =>
    path(LOOP, "d-hose d-wide") +
    path(LOOP, "d-flow", "sv-loop") +
    dot(44, 52, 13, "d-fill", "sv-hub") +
    path("M38 52l4.5 4.5 8-9", "d-tick") +
    dot(156, 52, 13, "d-lite", "sv-hub2") +
    path("M156 58V46m-5 5 5-5 5 5", "d-tick d-dark"),
  // Rows come in, the level rises.
  database: (id) =>
    `<clipPath id="${id}c">${path(JAR, "")}</clipPath>` +
    path(JAR, "d-panel") +
    `<g clip-path="url(#${id}c)"><g class="sv-level">` +
    `<path d="M52 48${WAVE}" class="d-soft"/>` +
    `<path d="M52 52${WAVE.replace("-6", " 6")}" class="d-fill"/></g></g>` +
    path(`${JAR}M120 18a34 10 0 0 0 68 0`) +
    [0, 1, 2]
      .map(
        (i) =>
          `<g class="sv-r${i}">` +
          rect(8, 10 + i * 30, 86, 24, 7, "d-panel d-edge") +
          dot(20, 22 + i * 30, 4, i % 2 ? "d-lite" : "d-fill") +
          bar(30, 19.5 + i * 30, [50, 36, 44][i]!) +
          `</g>`,
      )
      .join(""),
};

/** The drawing of a service. None, or one that is gone, shows the first. */
export default function ServiceDrawing({ drawing }: { drawing: string | null }) {
  const id = useId();
  const key = Object.keys(DRAWINGS).find((name) => name === drawing) ?? "mobile";
  const gradient = `${id}g`;
  const parts = DRAWINGS[key as keyof typeof DRAWINGS](id);
  return (
    <svg
      className="sv"
      viewBox="0 0 200 104"
      width="200"
      height="104"
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html:
          `<linearGradient id="${gradient}" x1="0" y1="0" x2="1" y2="1">` +
          `<stop offset="0" stop-color="var(--brand-deep)"/>` +
          `<stop offset="1" stop-color="var(--brand-fill)"/></linearGradient>` +
          parts.replaceAll('class="d-fill', `fill="url(#${gradient})" class="d-fill`),
      }}
    />
  );
}
