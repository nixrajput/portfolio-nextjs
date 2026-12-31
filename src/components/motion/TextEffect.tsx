"use client";

import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { followScroll } from "@/lib/liquid/follow";
import { words } from "./words";
import "@/styles/text.css";

type Kind = "letters" | "level" | "wipe" | "flow";

/** "A bit about me" as one hidden-from-sight copy for assistive technology and one span a letter. */
function letters(text: string) {
  let n = 0;
  return (
    <>
      <span className="vh">{text}</span>
      <span aria-hidden="true">
        {text.split(" ").map((word, w) => (
          <span key={w}>
            {w > 0 && " "}
            <span className="wd">
              {Array.from(word, (letter, i) => (
                <i key={i} style={{ "--i": n++ } as CSSProperties}>
                  {letter}
                </i>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}

/** As the letters do, "open-source" does not break at its hyphen. */
const whole = (text: string) =>
  text.split(/(\S+-\S+)/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="wd">
        {part}
      </span>
    ) : (
      part
    ),
  );

/**
 * Words that arrive in their own way: a heading in letters, a wipe or a rising level, and a
 * paragraph that inks in word by word. It is plain text unless it starts below the screen.
 * "letters" and "flow" need a plain string as children.
 */
export function TextEffect({ kind, children }: { kind: Kind; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<"plain" | "wait" | "said">("plain");

  const start = useCallback(
    (el: HTMLSpanElement) => {
      // The parent is watched: a wiped span has no visible area of its own.
      const box = el.parentElement!;
      let first = true;
      if (kind === "level") {
        const end = followScroll(box, (top, _height, screen, atEnd) => {
          if (first) {
            first = false;
            if (top < screen) return false;
            setPhase("wait");
          }
          const level = atEnd
            ? 1
            : Math.min(1, Math.max(0, (screen * 0.94 - top) / (screen * 0.42)));
          el.style.setProperty("--p", level.toFixed(3));
        });
        return () => {
          end();
          el.style.removeProperty("--p");
          setPhase("plain");
        };
      }
      let done = false;
      const seen = new IntersectionObserver(
        (entries) => {
          if (done) return;
          const entry = entries[entries.length - 1];
          if (first) {
            first = false;
            if (entry.boundingClientRect.top < window.innerHeight) return leave();
            setPhase("wait");
          } else if (entry.isIntersecting) {
            leave();
            setPhase("said");
          }
        },
        { threshold: 0.35, rootMargin: "0px 0px -8% 0px" },
      );
      const leave = () => {
        done = true;
        seen.disconnect();
      };
      seen.observe(box);
      return () => {
        leave();
        setPhase("plain");
      };
    },
    [kind],
  );
  useLiquid(ref, start);

  let content = children;
  if (typeof children === "string") {
    if (kind === "letters") content = phase === "plain" ? whole(children) : letters(children);
    if (kind === "flow" && phase !== "plain") content = words(children);
  }

  return (
    <span ref={ref} className={`fx-${kind}${phase === "plain" ? "" : ` ${phase}`}`}>
      {content}
    </span>
  );
}
