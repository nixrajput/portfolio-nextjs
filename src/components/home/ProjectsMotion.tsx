/* The motion of the section "Projects": the list that glides, and the card that
 * opens into quick view. The pictures live by ArtMotion. The portrait flies with fly too. */
import { apart } from "@/lib/art/kind";
import { run, stop } from "@/lib/liquid/clock";
import { settle, spring } from "@/lib/liquid/spring";
import { isLive } from "@/lib/look";

const { abs, max, min } = Math;
const clamp = (v: number) => min(1, max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

const PINNED = ["position", "left", "top", "width", "height", "z-index"];

/** Puts a row that glides back into the list. A row that was leaving is hidden again. */
function unpin(el: HTMLElement) {
  el.getAnimations().forEach((a) => a.id === "glide" && a.cancel());
  PINNED.forEach((property) => el.style.removeProperty(property));
  el.classList.remove("glides");
  if (el.dataset.leaving === undefined) return;
  delete el.dataset.leaving;
  el.hidden = true;
  el.inert = false;
}

/**
 * Changes what the list shows. change() has to set "hidden" on the rows before it returns. The rows
 * that stay glide to their new places, and so does everything after the list.
 */
export function glide(grid: HTMLElement, after: HTMLElement[], change: () => void) {
  if (!isLive()) return change();
  const rows = [...grid.children] as HTMLElement[];
  const box = grid.getBoundingClientRect();
  const before = new Map(
    [...rows.filter((row) => !row.hidden), ...after].map((el) => [
      el,
      { box: el.getBoundingClientRect(), opacity: Number(getComputedStyle(el).opacity) },
    ]),
  );
  [...rows, ...after].forEach(unpin);
  change();

  for (const row of rows) {
    const was = before.get(row);
    if (!row.hidden || !was) continue;
    // It leaves where it stood, under the rows that move up.
    row.hidden = false;
    row.dataset.leaving = "";
    row.inert = true;
    Object.assign(row.style, {
      position: "absolute",
      left: `${was.box.left - box.left}px`,
      top: `${was.box.top - box.top}px`,
      width: `${was.box.width}px`,
      height: `${was.box.height}px`,
      zIndex: "-1",
    });
    const leaving = row.animate(
      [
        { opacity: was.opacity, transform: "none" },
        { opacity: 0, transform: "scale(.94)" },
      ],
      { duration: 200, easing: "ease-out", fill: "forwards" },
    );
    leaving.id = "glide";
    leaving.onfinish = () => unpin(row);
  }

  const stay = [...rows.filter((row) => !row.hidden && !("leaving" in row.dataset)), ...after];
  const places = stay.map((el) => el.getBoundingClientRect());
  const easing = CSS.supports("transition-timing-function", "linear(0,1)")
    ? "linear(0,.023 2.8%,.094 6%,.182 9%,.393 15.5%,.591 22.2%,.738 28.7%,.844 35.5%,.921 43.2%,.972 53.2%,.995 65.5%,1)"
    : "cubic-bezier(.22,1,.36,1)";
  let fresh = 0;
  stay.forEach((el, i) => {
    const was = before.get(el);
    const now = places[i]!;
    let moving: Animation;
    if (!was)
      moving = el.animate(
        [
          { opacity: 0, transform: "translateY(-22px) scale(.97)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 340,
          delay: 60 + min(fresh++, 7) * 35,
          easing: "cubic-bezier(.22,1,.36,1)",
          fill: "backwards",
        },
      );
    else {
      const dx = was.box.left - now.left;
      const dy = was.box.top - now.top;
      const row = "card" in el.dataset;
      if (abs(dx) + abs(dy) < 1 && was.opacity > 0.99) return;
      // What is far below the screen needs no motion.
      if (!row && min(now.top, was.box.top) > window.innerHeight + 60) return;
      moving = el.animate(
        [
          { opacity: was.opacity, transform: `translate(${dx}px,${dy}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 520, easing },
      );
      if (row) {
        el.classList.add("glides");
        moving.onfinish = () => el.classList.remove("glides");
      }
    }
    moving.id = "glide";
  });
}

/** What a flight paints between the card (q = 0) and the panel (q = 1). */
export type Look = {
  paint(q: number, l: number, t: number, r: number, b: number): void;
  rest(): void;
  /** Takes back what was done outside the dialog. */
  off?(): void;
};

/** A copy of the card flies with the sheet, and the panel comes through it. */
function cardLook(box: HTMLElement, card: HTMLElement): Look {
  const find = (name: string) => box.querySelector<HTMLElement>(name)!;
  const [sheet, twin, panel] = [".sheet", ".twin", ".panel"].map(find) as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
  ];
  const radius = min(
    parseFloat(getComputedStyle(card).borderTopLeftRadius) || 20,
    card.offsetHeight / 2,
  );
  const size = card.getBoundingClientRect();
  // Its drawing needs ids of its own.
  twin.innerHTML = apart(card.outerHTML, "twin-");
  twin.querySelectorAll(".lit-light").forEach((light) => light.remove());
  // inert stops the focus, but the dialog would still take the copy's button as its first Tab stop.
  twin.querySelectorAll("a, button").forEach((el) => el.setAttribute("tabindex", "-1"));
  twin
    .querySelectorAll("*")
    .forEach((el) => el.classList.remove("rise", "wait", "lit", "play", "wet"));
  Object.assign(twin.style, { width: `${size.width}px`, height: `${size.height}px` });
  return {
    paint(q, l, t, r, b) {
      const right = document.documentElement.clientWidth - r;
      panel.style.opacity = String(part(q, 0.3, 0.8));
      twin.style.opacity = String(1 - part(q, 0, 0.35));
      twin.style.transform = `translate(${l}px,${t}px)`;
      sheet.style.clipPath = `inset(${t}px ${right}px ${window.innerHeight - b}px ${l}px round ${mix(radius, 24, q)}px)`;
    },
    rest() {
      sheet.style.background = "none";
      twin.style.opacity = "0";
      panel.style.opacity = "1";
    },
  };
}

/**
 * The card opens into a dialog from its own place, and closes back into it. box holds .scrim,
 * .sheet and .panel. closed() runs when the dialog can go. Call off() when it is gone.
 */
export function fly(
  box: HTMLElement,
  card: HTMLElement,
  closed: () => void,
  look: Look = cardLook(box, card),
) {
  const find = (name: string) => box.querySelector<HTMLElement>(name)!;
  const [scrim, sheet, panel] = [".scrim", ".sheet", ".panel"].map(find) as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
  ];
  const root = document.documentElement;
  const edges = [0, 0, 0, 0].map(() => spring());
  const shown = spring();
  // The portrait has an edge of its own, which must be there again when the flight ends.
  const clip = card.style.clipPath;
  // Without motion it has none, also when the motion ended during the flight.
  const uncover = () => (card.style.clipPath = isLive() ? clip : "");
  let pull = [14, 14, 14, 14];
  let open = true;
  let resting = false;

  const shut = () => {
    // The card has to be visible again, or it cannot take the focus back.
    uncover();
    closed();
  };
  const rest = () => {
    resting = true;
    sheet.style.clipPath = "none";
    scrim.style.opacity = "1";
    look.rest();
  };
  const task = (dt: number) => {
    const still = [
      ...edges.map((s, i) => settle(s, pull[i]!, dt, open ? 0.7 : 1.5)),
      settle(shown, open ? 9 : 15, dt, 0.012),
    ].every(Boolean);
    const q = shown.at;
    const [l, t, r, b] = edges.map((s) => s.at) as [number, number, number, number];
    scrim.style.opacity = String(q);
    look.paint(q, l, t, r, b);
    if (still) {
      if (open) rest();
      else shut();
    }
    return !still;
  };
  const place = (at: DOMRect) =>
    [at.left, at.top, at.right, at.bottom].forEach((v, i) =>
      Object.assign(edges[i]!, { at: v, v: 0 }),
    );
  const move = (from: DOMRect, to: DOMRect) => {
    const x = to.left + to.right - from.left - from.right;
    const y = to.top + to.bottom - from.top - from.bottom;
    // The edges in front run ahead of the edges behind.
    pull = [x < 0, y < 0, x > 0, y > 0].map((front) => (front ? 17 : 12) * (open ? 1 : 1.35));
    [to.left, to.top, to.right, to.bottom].forEach((goal, i) => (edges[i]!.goal = goal));
    resting = false;
    sheet.style.background = "";
    run(task);
  };

  root.classList.add("locked");
  const from = card.getBoundingClientRect();
  place(from);
  shown.goal = 1;
  if (isLive()) {
    card.style.clipPath = "inset(50%)";
    move(from, panel.getBoundingClientRect());
    task(0.001);
  } else rest();

  return {
    /** at: where the picture is now, if a finger has moved it. */
    close(at?: DOMRect) {
      if (!open) return;
      open = false;
      // A row that folded away behind the dialog has no place to fly to.
      if (!isLive() || card.hidden) return shut();
      // A panel at rest may have moved with the window.
      const now = at ?? (resting ? panel.getBoundingClientRect() : undefined);
      if (now) place(now);
      shown.goal = 0;
      move(panel.getBoundingClientRect(), card.getBoundingClientRect());
    },
    off() {
      stop(task);
      look.off?.();
      uncover();
      root.classList.remove("locked");
    },
  };
}
