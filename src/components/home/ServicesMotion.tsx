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
  children,
}: {
  name: string;
  controls: string;
  style: CSSProperties;
  children: ReactNode;
}) {
  const card = useRef<HTMLElement>(null);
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
      onClick={(e) => {
        // A click that ends a selection of text is not a wish to close.
        if ((e.target as Element).closest("button") || !String(window.getSelection()))
          setOpen(!open);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
      }}
    >
      {children}
      <button
        type="button"
        className="svc-turn"
        aria-expanded={open !== false}
        aria-controls={controls}
        aria-label={`More about ${name}`}
      >
        <ChevronUp className="i" aria-hidden />
      </button>
    </article>
  );
}
