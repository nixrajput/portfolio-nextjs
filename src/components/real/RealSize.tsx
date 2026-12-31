"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** The width of the content of the site at this window: the window without --gut of base.css. */
const siteWidth = () =>
  document.documentElement.clientWidth -
  2 * Math.max(24, innerWidth * 0.06, (innerWidth - 1680) / 2);

/**
 * A part of the site, laid out as wide as on the site and then zoomed into this box, at most 1.12
 * times. "card" names the part that fills the box, if that is not the whole width. The box is inert:
 * it is a picture of the real thing.
 */
export function RealSize({ card, children }: { card?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = box.current!;
    const part = outer.firstElementChild as HTMLElement;
    let fitted = "";
    const fit = () => {
      const room = outer.clientWidth;
      const width = siteWidth();
      // A zoom changes the height of the box, and the observer calls again.
      if (!room || fitted === `${room} ${width}`) return;
      fitted = `${room} ${width}`;
      part.style.zoom = "1";
      part.style.width = `${width}px`;
      const full = card ? part.querySelector<HTMLElement>(card)!.offsetWidth : width;
      part.style.zoom = String(Math.min(1.12, room / full));
    };
    const eye = new ResizeObserver(fit);
    eye.observe(outer);
    addEventListener("resize", fit);
    fit();
    return () => {
      eye.disconnect();
      removeEventListener("resize", fit);
    };
  }, [card]);

  return (
    <div
      ref={box}
      inert
      className={`real min-w-0 ${card ? "overflow-hidden" : "overflow-clip [overflow-clip-margin:14px]"}`}
    >
      <div>{children}</div>
    </div>
  );
}
