"use client";

import { useCallback, useRef } from "react";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import "@/styles/text.css";

/**
 * A number that counts up once, when it comes in from below. The true number is always the text.
 * The running one lies over it, from data-now.
 */
export function Num({ value }: { value: number | string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = String(value);

  const start = useCallback(
    (el: HTMLSpanElement) => {
      const end = parseInt(text, 10);
      const tail = text.slice(String(end).length);
      // Small counts are not worth a run. The four numbers of About always are.
      if (!(end >= (el.closest(".stats") ? 2 : 10))) return () => {};
      const seconds = Math.min(1.3, Math.max(0.6, 0.45 + end / 400));
      let first = true;
      let done = false;
      let t = 0;
      const show = (n: number) => (el.dataset.now = `${n}${tail}`);
      const count = (dt: number) => {
        t += dt / seconds;
        if (t >= 1) {
          el.classList.remove("run");
          return false;
        }
        show(Math.round(end * (1 - (1 - t) ** 3)));
        return true;
      };
      const seen = new IntersectionObserver(
        (entries) => {
          // WebKit and Firefox can still call after disconnect().
          if (done) return;
          const entry = entries[entries.length - 1];
          if (first) {
            first = false;
            // On the screen at the start, or passed: it keeps its number. A number without a box,
            // for example in a folded row, is not painted yet: it waits.
            const { top, height } = entry.boundingClientRect;
            if (top < window.innerHeight && height !== 0) leave();
          } else if (entry.isIntersecting) {
            leave();
            show(0);
            el.classList.add("run");
            run(count);
          }
        },
        { rootMargin: "0px 0px -8% 0px" },
      );
      const leave = () => {
        done = true;
        seen.disconnect();
      };
      seen.observe(el);
      return () => {
        leave();
        stop(count);
        el.classList.remove("run");
        delete el.dataset.now;
      };
    },
    [text],
  );
  useLiquid(ref, start);

  return (
    <span ref={ref} className="num">
      <span>{text}</span>
    </span>
  );
}
