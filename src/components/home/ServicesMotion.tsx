"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import { useMounted } from "@/hooks/useMounted";

/**
 * The card of a service that has more to read. The server sends it open, so that nothing is hidden
 * without a script. Both states have the same height (styles/services.css).
 */
export default function ServicesMotion({
  name,
  controls,
  style,
  face,
  children,
}: {
  name: string;
  controls: string;
  style: CSSProperties;
  face: ReactNode;
  /** The full text. It follows the button, so that a screen reader meets the button first. */
  children: ReactNode;
}) {
  const card = useRef<HTMLElement>(null);
  // Where the mouse went down. A finger moves a little in a tap, and selects by a long press.
  const down = useRef<{ x: number; y: number }>(null);
  // Undefined until the script runs. A card that the browser makes is folded from the start.
  const [open, setOpen] = useState<boolean | undefined>(useMounted() ? false : undefined);

  // A card from the server folds by itself only when it is not on the screen.
  useEffect(() => {
    const box = card.current!.getBoundingClientRect();
    setOpen((now) => now ?? (box.top < window.innerHeight && box.bottom > 0));
  }, []);

  return (
    <article
      ref={card}
      className="svc rise"
      style={style}
      data-ready={open === undefined ? undefined : ""}
      data-folded={open === false ? "" : undefined}
      onPointerDown={(e) => {
        down.current = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null;
      }}
      onClick={(e) => {
        const from = down.current;
        down.current = null;
        const selection = window.getSelection()!;
        if (!(e.target as Element).closest("button")) {
          // A finger selects by a long press, and a tap moves: only the selection tells them apart.
          if (!from) {
            if (String(selection)) return;
          } else {
            // Up to 4 px the mouse clicked, even if the shake selected a letter. The second click of
            // a double click and a click with Shift select text.
            const way = Math.hypot(e.clientX - from.x, e.clientY - from.y);
            if (way > 4 || e.detail > 1 || e.shiftKey) return;
            if (String(selection).length === 1) selection.removeAllRanges();
          }
        }
        setOpen(!open);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
      }}
    >
      {face}
      <button
        type="button"
        className="svc-turn"
        aria-expanded={open !== false}
        aria-controls={controls}
        aria-label={`More about ${name}`}
      >
        <ChevronUp className="i" aria-hidden />
      </button>
      {children}
    </article>
  );
}
