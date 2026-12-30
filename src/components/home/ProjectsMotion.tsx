/* The motion of the section "Projects": counts that count, the list that glides, and the card that
 * opens into quick view. The pictures live by ArtMotion. */
import { apart } from "@/lib/art/kind";
import { run, stop } from "@/lib/liquid/clock";
import { settle, spring } from "@/lib/liquid/spring";
import { isLive } from "@/lib/look";

const { abs, max, min, round } = Math;
const clamp = (v: number) => min(1, max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

/** Counts from 0 to the number of data-n. The true number stays in the text all the time. */
export function count(el: HTMLElement, least: number) {
  const end = el.dataset.n ?? "";
  const n = parseInt(end);
  const tail = end.slice(String(n).length);
  if (!isLive() || !(n >= least)) return el.classList.remove("run");
  const length = min(1.3, max(0.6, 0.45 + n / 400));
  let t = 0;
  el.dataset.now = 0 + tail;
  el.classList.add("run");
  run((dt) => {
    t += dt / length;
    if (t >= 1 || !isLive()) {
      el.classList.remove("run");
      return false;
    }
    el.dataset.now = round(n * (1 - (1 - t) ** 3)) + tail;
    return true;
  });
}

/**
 * A count below the screen waits at 0 and runs when it comes in. A number that is painted already
 * when the script arrives stays as it is, so none drops from its value to 0. Small numbers stay.
 */
export function watchCounts(root: HTMLElement) {
  // No rootMargin: a number that is in view must not rest at 0.
  const eye = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      eye.unobserve(target);
      count(target as HTMLElement, 10);
    }
  });
  const waiting = [...root.querySelectorAll<HTMLElement>(".counts .num")].filter(
    (el) =>
      isLive() &&
      Number(el.dataset.n) >= 10 &&
      // A number in a folded row has no box: it is not painted.
      !(el.getClientRects().length && el.getBoundingClientRect().top < window.innerHeight),
  );
  for (const el of waiting) {
    el.dataset.now = "0";
    el.classList.add("run");
    eye.observe(el);
  }
  return () => {
    eye.disconnect();
    waiting.forEach((el) => el.classList.remove("run"));
  };
}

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

/**
 * The card opens into quick view from its own place, and closes back into it. box holds .scrim,
 * .sheet, .twin and .panel. closed() runs when the dialog can go. Call off() when it is gone.
 */
export function fly(box: HTMLElement, card: HTMLElement, closed: () => void) {
  const find = (name: string) => box.querySelector<HTMLElement>(name)!;
  const [scrim, sheet, twin, panel] = [".scrim", ".sheet", ".twin", ".panel"].map(find) as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
    HTMLElement,
  ];
  const root = document.documentElement;
  const edges = [0, 0, 0, 0].map(() => spring());
  const shown = spring();
  const radius = min(
    parseFloat(getComputedStyle(card).borderTopLeftRadius) || 20,
    card.offsetHeight / 2,
  );
  let pull = [14, 14, 14, 14];
  let open = true;

  const shut = () => {
    // The card has to be visible again, or it cannot take the focus back.
    card.style.clipPath = "";
    closed();
  };
  const rest = () => {
    sheet.style.background = sheet.style.clipPath = "none";
    twin.style.opacity = "0";
    panel.style.opacity = scrim.style.opacity = "1";
  };
  const task = (dt: number) => {
    const still = [
      ...edges.map((s, i) => settle(s, pull[i]!, dt, open ? 0.7 : 1.5)),
      settle(shown, open ? 9 : 15, dt, 0.012),
    ].every(Boolean);
    const q = shown.at;
    const [l, t, r, b] = edges.map((s) => s.at) as [number, number, number, number];
    scrim.style.opacity = String(q);
    panel.style.opacity = String(part(q, 0.3, 0.8));
    twin.style.opacity = String(1 - part(q, 0, 0.35));
    twin.style.transform = `translate(${l}px,${t}px)`;
    sheet.style.clipPath = `inset(${t}px ${root.clientWidth - r}px ${window.innerHeight - b}px ${l}px round ${mix(radius, 24, q)}px)`;
    if (still) {
      if (open) rest();
      else shut();
    }
    return !still;
  };
  const move = (from: DOMRect, to: DOMRect) => {
    const x = to.left + to.right - from.left - from.right;
    const y = to.top + to.bottom - from.top - from.bottom;
    // The edges in front run ahead of the edges behind.
    pull = [x < 0, y < 0, x > 0, y > 0].map((front) => (front ? 17 : 12) * (open ? 1 : 1.35));
    [to.left, to.top, to.right, to.bottom].forEach((goal, i) => (edges[i]!.goal = goal));
    sheet.style.background = "";
    run(task);
  };

  root.classList.add("locked");
  const from = card.getBoundingClientRect();
  // A copy of the card flies with the sheet. Its drawing needs ids of its own.
  twin.innerHTML = apart(card.outerHTML, "twin-");
  twin.querySelectorAll(".lit-light").forEach((light) => light.remove());
  // inert stops the focus, but the dialog would still take the copy's button as its first Tab stop.
  twin.querySelectorAll("a, button").forEach((el) => el.setAttribute("tabindex", "-1"));
  twin
    .querySelectorAll("*")
    .forEach((el) => el.classList.remove("rise", "wait", "lit", "play", "wet"));
  Object.assign(twin.style, { width: `${from.width}px`, height: `${from.height}px` });
  [from.left, from.top, from.right, from.bottom].forEach((at, i) =>
    Object.assign(edges[i]!, { at, v: 0 }),
  );
  shown.goal = 1;
  if (isLive()) {
    card.style.clipPath = "inset(50%)";
    move(from, panel.getBoundingClientRect());
    task(0.001);
  } else rest();

  return {
    close() {
      if (!open) return;
      open = false;
      // A row that folded away behind the dialog has no place to fly to.
      if (!isLive() || card.hidden) return shut();
      shown.goal = 0;
      move(panel.getBoundingClientRect(), card.getBoundingClientRect());
    },
    off() {
      stop(task);
      card.style.clipPath = "";
      root.classList.remove("locked");
    },
  };
}
