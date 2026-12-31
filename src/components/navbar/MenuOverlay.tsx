"use client";

import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { isLive } from "@/lib/look";
import { run, stop } from "@/lib/liquid/clock";
import { blob, pathOf } from "@/lib/liquid/outline";
import { pill } from "@/lib/liquid/pill";
import { settle, spring } from "@/lib/liquid/spring";
import type { SocialRow } from "@/components/home/Contact";

export type MenuSection = { id: string; label: string };

const { min, max, abs, hypot } = Math;

/** Makes everything beside "own" inert, up to <body>. Returns the undo. */
function setAside(own: Element): () => void {
  const done: Element[] = [];
  for (let el = own; el !== document.body && el.parentElement; el = el.parentElement)
    for (const other of el.parentElement.children)
      if (other !== el && !other.hasAttribute("inert")) {
        other.setAttribute("inert", "");
        done.push(other);
      }
  return () => done.forEach((el) => el.removeAttribute("inert"));
}

/**
 * The full-screen menu: a drop grows out of the menu button, and a sheet of paper follows inside
 * it. The button stays in the bar, above the menu.
 */
export function MenuOverlay({
  open,
  onClose,
  button,
  after,
  sections,
  current,
  socials,
  tagline,
}: {
  open: boolean;
  onClose: () => void;
  button: RefObject<HTMLButtonElement | null>;
  /** Set it before a close: it runs when the menu is gone, and the button does not get the focus. */
  after: RefObject<(() => void) | null>;
  sections: MenuSection[];
  current: string;
  socials: SocialRow[];
  tagline: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const marker = useRef<ReturnType<typeof pill> | null>(null);
  // Kept between renders: a second click turns the drop round with the speed it has.
  const move = useRef<{ toggle(open: boolean): void; off(): void } | null>(null);

  useEffect(() => {
    const menu = box.current!;
    const lead = menu.querySelector<HTMLElement>(".lead")!;
    const paper = menu.querySelector<HTMLElement>(".paper")!;
    const root = document.documentElement;
    const a = spring();
    const b = spring();
    let shut = true;
    let ph = 0;
    let at = { x: 0, y: 0, W: 0, H: 0 };
    let timer: ReturnType<typeof setTimeout>;
    let release: (() => void) | null = null;

    // "inert" and the scroll lock style the whole page at once. So they wait until all is still.
    const hold = (on: boolean) => {
      clearTimeout(timer);
      if (on === !!release) return;
      root.classList.toggle("locked", on);
      if (on) release = setAside(menu.parentElement!);
      else {
        release!();
        release = null;
      }
    };

    // The goal lies beyond the edge of the screen, so the drop still has speed when it covers the
    // last corner, and the end is a clear one.
    const task = (dt: number) => {
      settle(a, shut ? 5 : 5.6, dt, 0);
      settle(b, shut ? 6.4 : 4.2, dt, 0);
      ph += dt * 5;
      if (shut ? max(a.at, b.at) <= 0 : min(a.at, b.at) >= 1) {
        for (const s of [a, b]) {
          s.at = shut ? 0 : 1;
          s.v = 0;
        }
        lead.style.clipPath = paper.style.clipPath = shut ? "" : "none";
        if (!shut) timer = setTimeout(hold, 360, true);
        else {
          menu.removeAttribute("data-shown");
          hold(false);
          const then = after.current;
          after.current = null;
          then?.();
        }
        return false;
      }
      const w = at.W / 2;
      const h = at.H / 2;
      const dx = w - at.x;
      const dy = h - at.y;
      const d = hypot(dx, dy) || 1;
      const big = min(at.W, at.H) * 0.05;
      const full = hypot(w, h) / 0.9 + big;
      for (const [el, s] of [
        [lead, a],
        [paper, b],
      ] as const) {
        const r = max(0, s.at) * full;
        const k = min(0.62 * r, d) / d;
        const wave = min(0.065 * r, big) * min(1, abs(s.v) * 1.1);
        const points = blob(at.x + dx * k, at.y + dy * k, r, { spin: s.at * 2.4, ph, wave });
        el.style.clipPath = `path("${pathOf(points)}")`;
      }
      return true;
    };

    const calm = (e: Event) => {
      if (!shut && !release) e.preventDefault();
    };
    menu.addEventListener("wheel", calm, { passive: false });
    menu.addEventListener("touchmove", calm, { passive: false });

    move.current = {
      toggle(next) {
        if (next === !shut) return;
        clearTimeout(timer);
        shut = !next;
        // Read on a close too: the screen can have another size by now.
        const r = button.current!.getBoundingClientRect();
        at = { x: r.right - 26, y: r.top + r.height / 2, W: root.clientWidth, H: innerHeight };
        if (next) {
          after.current = null;
          menu.setAttribute("data-shown", "");
          marker.current?.go(true);
        }
        // Read now: without motion the close below runs "after" at once.
        const back = !after.current;
        menu.classList.toggle("open", next);
        a.goal = b.goal = next ? 1.34 : -0.3;
        if (isLive()) run(task);
        else {
          for (const s of [a, b]) s.at = s.goal;
          stop(task);
          task(0);
        }
        if (next) {
          const link = list.current!.querySelector<HTMLElement>("[aria-current]");
          const first = link ?? list.current!.querySelector("a")!;
          first.focus({ preventScroll: true });
          // On a short screen the list scrolls, and the link can lie below the fold.
          first.scrollIntoView({ block: "nearest" });
        } else if (back) button.current!.focus({ preventScroll: true });
      },
      off() {
        stop(task);
        hold(false);
        menu.removeEventListener("wheel", calm);
        menu.removeEventListener("touchmove", calm);
      },
    };
    return () => move.current!.off();
  }, [after, button]);

  // The liquid pill marks the link under the mouse or with the focus, else the current section.
  useEffect(() => {
    const nav = list.current!;
    let pointed: Element | null = null;
    let focused: Element | null = null;
    const made = pill(nav, () => pointed ?? focused ?? nav.querySelector("[aria-current]"));
    marker.current = made;
    const linkAt = (e: Event) => (e.target as Element).closest?.(".list > .opt") ?? null;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !linkAt(e)) return;
      pointed = linkAt(e);
      made.go();
    };
    const leave = () => {
      pointed = null;
      made.go();
    };
    const focus = (e: FocusEvent) => {
      const link = linkAt(e);
      focused = link?.matches(":focus-visible") ? link : null;
      made.go();
    };
    const blur = () => {
      focused = null;
      made.go();
    };
    nav.addEventListener("pointerover", over);
    nav.addEventListener("pointerleave", leave);
    nav.addEventListener("focusin", focus);
    nav.addEventListener("focusout", blur);
    return () => {
      made.off();
      nav.removeEventListener("pointerover", over);
      nav.removeEventListener("pointerleave", leave);
      nav.removeEventListener("focusin", focus);
      nav.removeEventListener("focusout", blur);
    };
  }, [sections]);

  useEffect(() => {
    move.current!.toggle(open);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, onClose]);

  return (
    <div ref={box} id="site-menu" className="menu" role="dialog" aria-label="Navigation">
      <div className="wave lead" />
      <div className="wave paper">
        <div className="menu-in wrap">
          <nav
            ref={list}
            className="choices list"
            aria-label="Sections"
            style={{ "--n": sections.length } as CSSProperties}
          >
            {sections.map((s, i) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="opt"
                style={{ "--i": i } as CSSProperties}
                aria-current={s.id === current ? "true" : undefined}
                data-testid="menu-section-link"
              >
                <b>{String(i + 1).padStart(2, "0")}</b>
                <span>{s.label}</span>
              </a>
            ))}
          </nav>
          <div className="menu-foot">
            <span>
              {[...socials]
                .sort((x, y) => x.order - y.order)
                .map((s) => (
                  <a
                    key={s.url}
                    className="link wet"
                    href={s.url}
                    {...(s.url.startsWith("http") && s.platform.toLowerCase() !== "email"
                      ? { target: "_blank", rel: "noopener noreferrer" }
                      : {})}
                  >
                    {s.platform === "x" ? "X" : s.platform}
                  </a>
                ))}
            </span>
            {tagline && <span>{tagline}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
