"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import { blob, pathOf, type Point } from "@/lib/liquid/outline";
import { settle, spring } from "@/lib/liquid/spring";
import { onMotion } from "@/lib/look";

const { abs, atan2, exp, hypot, max, min, sin, PI } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const f = (n: number) => n.toFixed(1);

// Shares of the run: the fall ends at FALL, and at FULL the drop covers the screen.
const FALL = 0.26;
const FULL = 0.92;

// The dot of the logo in the bar, which comes before the page.
const DOT = 'circle[cx="21"][r="2.2"]';

function start(section: HTMLElement) {
  const root = document.documentElement;
  const find = (selector: string) => section.querySelector<HTMLElement>(selector)!;
  const pin = find(".pin");
  const sea = find(".sea");
  const inside = find(".sea .say");
  const tint = find(".sea > .tint");
  const glint = find(".glint");
  const halo = find(".halo");
  // The bar, its logo and its white copy (.dip) belong to another component.
  let bar: Element | null = null;
  let dip: HTMLElement | null = null;
  let dipTint: HTMLElement | null = null;
  let dots: SVGElement[] = [];

  // Sizes, read on load and when something changes, never inside a frame.
  const G = { W: 0, H: 0, top: 0, pin: 0, run: 1, skirt: 0, V: 0, lx: 32, ly: 32 };
  const t = spring();
  let energy = 0;
  let phase = 0;
  let y = scrollY;
  let lastY = y;
  let hidden: boolean | null = null;
  let wide = innerWidth;

  function measure() {
    y = scrollY;
    G.W = root.clientWidth;
    G.H = innerHeight;
    G.top = section.getBoundingClientRect().top + y;
    G.pin = pin.offsetHeight;
    G.run = max(1, section.offsetHeight - G.pin);
    G.skirt = clamp(G.W * 0.11, 64, 168);
    G.V = sea.offsetHeight - G.skirt;
    bar = document.querySelector(".bar");
    dip = document.querySelector<HTMLElement>(".dip");
    dipTint = dip?.querySelector<HTMLElement>(".tint") ?? null;
    const mark = document.querySelector(DOT)?.closest("svg");
    if (!mark) return;
    dots = [...mark.querySelectorAll<SVGElement>('circle[cx="21"]')];
    // The svg and not the circle: the logo may move its dot. 21 and 9 are its place in a box of 32.
    const box = mark.getBoundingClientRect();
    G.lx = box.left + (box.width * 21) / 32;
    G.ly = box.top + (box.height * 9) / 32;
  }

  const showDots = (opacity: "" | "0") => dots.forEach((dot) => (dot.style.opacity = opacity));

  function hide() {
    if (hidden) return;
    hidden = true;
    sea.style.visibility = "hidden";
    halo.style.opacity = "0";
    if (dip) {
      dip.style.visibility = "hidden";
      dip.style.setProperty("--ink", "hidden");
    }
    showDots("");
    bar?.classList.remove("clear");
    root.classList.remove("covered");
  }

  /** at: place in the run, 0 to 1. into and after: pixels past its start and past its end. */
  function paint(at: number, into: number, after: number) {
    const { W, V, pin: P, skirt, lx, ly } = G;
    const hang = smooth(clamp(1 + into / (0.45 * G.H)));
    if (hang <= 0 || after > V + skirt) return hide();
    hidden = false;
    const cx = W / 2;
    const cy = P / 2;
    const before = max(0, -into);
    const past = max(0, after);
    const u = part(at, 0, FALL);
    const g = part(at, 0.32, FULL) ** 1.9;
    const r0 = clamp(min(W, P) * 0.055, 22, 46);
    let points: Point[];
    // The drop is below the bar, so its white copy is not needed.
    let low = true;
    if (at < FULL) {
      let x = cx;
      let top = cy;
      let r = r0;
      let form: Parameters<typeof blob>[3] = { spin: 5 * at, ph: phase };
      if (u < 1) {
        const tail = hang * (1 - part(u, 0.8, 1));
        r = mix(mix(2.2, 5.5, hang), r0, u);
        x = mix(lx, cx, smooth(u));
        top = ly + (cy - ly) * (0.3 * u + 0.7 * u * u) + tail * r * 2.5 * (1 - u) ** 4;
        const dir = atan2((cx - lx) * 6 * u * (1 - u), (cy - ly) * (0.3 + 1.4 * u));
        form = { ...form, tail, dir };
        low = top - r * 3.2 > 70;
      } else {
        const hit = sin(PI * part(at, FALL, 0.38));
        const big = min(W, V) * 0.042;
        const full = hypot(cx, max(cy, V - cy)) / 0.905 + big;
        r = mix(r0, full, g);
        const wave = min(0.11 * r, big) * energy;
        form = { ...form, sx: 1 + 0.34 * hit, sy: 1 - 0.3 * hit, wave };
        low = top - r * 1.12 - big > 70;
      }
      points = blob(x, top, r, form);
      const place = `translate(${f(x)}px,${f(top - before)}px)`;
      halo.style.transform = `${place} scale(${f(clamp(r / 30, 0.3, 1.6))})`;
      halo.style.opacity = String(at > 0 ? 1 - part(at, 0.32, 0.46) : 0);
      glint.style.transform = `translate(${f(x - r * 0.34)}px,${f(top - before - r * 0.42)}px) scale(${f(r / 15)})`;
      glint.style.opacity = String(part(u, 0.3, 0.7) * 0.7 * (1 - part(at, 0.36, 0.46)));
    } else {
      low = false;
      halo.style.opacity = glint.style.opacity = "0";
      const open = smooth(part(at, FULL, 1));
      const sag = (1 - 0.85 * clamp(after / V)) * skirt * 0.76 * open;
      const w = skirt * 0.2 * energy * open;
      points = [
        [-W, -V],
        [2 * W, -V],
        [W + 60, V * 0.6],
      ];
      for (let i = 0; i <= 24; i++) {
        const k = 1 - i / 12;
        const waves = 0.6 * sin(5 * k + phase) + 0.4 * sin(9 * k - phase * 1.3);
        points.push([cx + k * (cx + 60), V + sag * (1 - k * k) + w * waves]);
      }
      points.push([-60, V * 0.6]);
    }
    inside.style.opacity = String(part(at, 0.4, 0.48));
    tint.style.opacity = String(1 - part(u, 0.3, 0.95));
    sea.style.visibility = at > 0 ? "visible" : "hidden";
    if (at > 0) sea.style.clipPath = `path("${pathOf(points, -before)}")`;
    if (dip) {
      if (dipTint) dipTint.style.opacity = tint.style.opacity;
      dip.style.visibility = low ? "hidden" : "visible";
      dip.style.setProperty("--ink", !low && at > 0.3 ? "visible" : "hidden");
      if (!low) {
        dip.style.clipPath = `path("${pathOf(points, -past)}")`;
        dip.style.backgroundPosition = `0 ${-past}px`;
      }
    }
    showDots(at < FULL && hang > 0.01 ? "0" : "");
    bar?.classList.toggle("clear", into >= 0 && past < V - 70);
    // The glow (Glow.tsx) rests under a drop that covers the screen.
    root.classList.toggle("covered", at >= FULL && after < 1);
  }

  function fall(dt: number) {
    const into = y - G.top;
    const goal = clamp(into / G.run);
    // A jump over most of the run does not play through it.
    if (abs(goal - t.at) > 0.6) {
      t.at = goal;
      t.v = 0;
    }
    t.goal = goal;
    const rest = settle(t, goal === 0 || goal === 1 ? 30 : 16, dt, 0.0004);
    const want = clamp((abs(y - lastY) / G.H / dt) * 0.6);
    lastY = y;
    energy += (want - energy) * (1 - exp(-dt * (want > energy ? 12 : 1.4)));
    phase += dt * (0.5 + 3 * energy) * min(1, energy * 5);
    paint(t.at, into, into - G.run);
    if (hidden) energy = 0;
    return !rest || energy > 0.012;
  }

  function scrolled() {
    y = scrollY;
    if ((y > G.top - G.H && y < G.top + G.run + G.V + G.H) || !hidden) run(fall);
  }

  /** Puts the drop in its place at once, for a load and for a new size. */
  function sync() {
    measure();
    const into = y - G.top;
    const goal = clamp(into / G.run);
    Object.assign(t, { at: goal, goal, v: 0 });
    energy = 0;
    lastY = y;
    hidden = null;
    paint(goal, into, into - G.run);
    scrolled();
  }

  function resized() {
    if (innerWidth === wide && hidden) return measure();
    wide = innerWidth;
    sync();
  }

  let alive = true;
  addEventListener("scroll", scrolled, { passive: true });
  addEventListener("resize", resized);
  const eye = new ResizeObserver(() => {
    measure();
    scrolled();
  });
  eye.observe(document.body);
  sync();
  void document.fonts.ready.then(() => alive && sync());

  return () => {
    alive = false;
    removeEventListener("scroll", scrolled);
    removeEventListener("resize", resized);
    eye.disconnect();
    stop(fall);
    for (const el of [sea, dip, dipTint, tint, inside, glint, halo]) el?.removeAttribute("style");
    showDots("");
    bar?.classList.remove("clear");
    root.classList.remove("covered");
  };
}

/** The switch "Animations" and a turned phone change the height of the section. The page stays. */
function useKeepPlace(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // What the visitor reads after the drop. styles/drop.css also moves it down with motion, so the
    // height of the drop alone does not tell how far this moves.
    const content = () =>
      el.nextElementSibling!.querySelector(".wrap")!.getBoundingClientRect().top;
    // The place before the change: it cannot be read after it.
    let y = 0;
    let top = 0;
    let height = 0;
    let lead = 0;
    let wide = innerWidth;
    // On a turn WebKit moves the page itself and reports that scroll before the resize.
    const note = () => {
      if (innerWidth === wide) y = scrollY;
    };
    const size = () => {
      // The observer also calls when a navigation takes the page away. On a new width the old place
      // is still needed: turned() takes it, and WebKit can call the observer first.
      if (!el.isConnected || innerWidth !== wide) return;
      note();
      const box = el.getBoundingClientRect();
      top = box.top + y;
      height = el.offsetHeight;
      lead = content() - box.top;
    };
    const eye = new ResizeObserver(size);
    eye.observe(el);
    size();
    addEventListener("scroll", note, { passive: true });
    // A turned phone gives the section another height. A visitor inside it stays at the same part.
    const turned = () => {
      if (innerWidth === wide) return;
      wide = innerWidth;
      const share = (y - top) / height;
      if (share <= 0 || share >= 1) return;
      const to = el.getBoundingClientRect().top + scrollY + share * el.offsetHeight;
      scrollTo({ top: to, behavior: "instant" });
      size();
    };
    addEventListener("resize", turned);
    const off = onMotion(() => {
      if (y > top - innerHeight / 2 && y < top + height - innerHeight / 2)
        // Not scrollIntoView: in the preview it also scrolls the admin page around the frame.
        scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" });
      else if (y > top) {
        const moved = content() - el.getBoundingClientRect().top - lead;
        scrollTo({ top: y + moved, behavior: "instant" });
      }
      size();
    });
    return () => {
      off();
      eye.disconnect();
      removeEventListener("scroll", note);
      removeEventListener("resize", turned);
    };
  }, [ref]);
}

export function DropMotion({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  // Before useLiquid: listeners run in this order, and the drop must be painted at the new place.
  useKeepPlace(ref);
  useLiquid(ref, start);
  return (
    <section ref={ref} id="drop" className={className}>
      {children}
    </section>
  );
}
