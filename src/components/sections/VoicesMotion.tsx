"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLiquid } from "@/hooks/useLiquid";
import { pill } from "@/lib/liquid/pill";
import { isLive } from "@/lib/look";

/** Under this key: what the section showed when the visitor left, and where they were. */
const LEFT = "voices-left";
type Left = { folded: boolean; at: number; held: boolean; y: number };
let restored = false;

/**
 * A step back reads its own history entry, and a new visit has none. A reload reads sessionStorage:
 * an entry does not keep what is written to it while the page unloads for a reload.
 */
function kept(): Left | null | undefined {
  if (restored) return null;
  restored = true;
  const [entry] = performance.getEntriesByType?.("navigation") ?? [];
  if ((entry as PerformanceNavigationTiming | undefined)?.type !== "reload")
    return (history.state as { [LEFT]?: Left } | null)?.[LEFT];
  try {
    return JSON.parse(sessionStorage.getItem(LEFT) ?? "null") as Left | null;
  } catch {
    return null;
  }
}

function keep(left: Left) {
  history.replaceState({ ...history.state, [LEFT]: left }, "");
  try {
    sessionStorage.setItem(LEFT, JSON.stringify(left));
  } catch {
    // Storage is blocked: a reload then counts as a new visit.
  }
}

/**
 * The voices stand below each other. With motion on they fold into one place, one shown at a time,
 * and the chosen name fills while its words are read. The end of that animation brings the next one.
 */
export function VoicesMotion({
  voices,
}: {
  voices: { id: string; name: string; seconds: number; voice: ReactNode }[];
}) {
  const count = voices.length;
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState(0);
  const [held, setHeld] = useState(false);
  const [folded, setFolded] = useState(false);
  // Null: the words were never dimmed. False: they wait below the screen. True: they inked in.
  const [heard, setHeard] = useState<boolean | null>(null);
  const [near, setNear] = useState(false);
  const shown = at < count ? at : 0;

  const box = useRef<HTMLDivElement>(null);
  const who = useRef<HTMLDivElement>(null);
  const marker = useRef<ReturnType<typeof pill>>(null);
  const returnTo = useRef<number>(null);
  // A ref: development runs the effect twice, and the second run has to find the voices folded.
  const one = useRef(false);

  const show = (next: number) => {
    if (next === shown) return;
    setAt(next);
    setTurn((t) => t + 1);
  };
  /** After a choice the voices stand still, and a screen reader says the new one. */
  const choose = (next: number) => {
    if (held) return show(next);
    setHeld(true);
    // One frame, so that the text changes in a region that is already live.
    requestAnimationFrame(() => show(next));
  };

  const start = useCallback((el: HTMLDivElement) => {
    const talk = el.firstElementChild as HTMLElement;
    let inView = false;
    let over = false;

    // What stands above the screen grows or shrinks: the visitor keeps their place.
    const reshape = (change: () => void) => {
      const was = el.getBoundingClientRect().bottom;
      if (was > 0) return flushSync(change);
      const root = document.documentElement;
      root.style.overflowAnchor = "none";
      flushSync(change);
      const moved = el.getBoundingClientRect().bottom - was;
      if (moved) window.scrollBy({ top: moved, behavior: "instant" });
      requestAnimationFrame(() => (root.style.overflowAnchor = ""));
    };

    const eye = new IntersectionObserver(
      (entries) => {
        // WebKit and Firefox can still call after disconnect().
        if (over) return;
        const entry = entries[entries.length - 1];
        const { top, bottom, height } = entry.boundingClientRect;
        if (one.current) {
          const part = entry.intersectionRect.height / Math.min(height, window.innerHeight);
          inView = part >= 0.5;
          setNear(inView && !document.hidden);
          if (part >= 0.3) setHeard((h) => (h === null ? h : true));
          return;
        }
        // Fold only when no voice that the visitor sees goes away. Until then, all stay.
        const above = bottom <= 0;
        const below = top >= window.innerHeight;
        const second = talk.children[1];
        if (!above && !below && second && second.getBoundingClientRect().top < window.innerHeight)
          return;
        one.current = true;
        reshape(() => {
          setFolded(true);
          if (below) setHeard(false);
        });
        // A new call, for the new height.
        eye.unobserve(talk);
        eye.observe(talk);
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    const hidden = () => setNear(inView && !document.hidden);

    // A reload or a step back returns the visitor by the height the page had. So the voices take the
    // shape they had then, also on the screen.
    const left = kept();
    if (left?.folded) {
      one.current = true;
      returnTo.current = left.y;
      setAt(left.at);
      setHeld(left.held);
      setFolded(true);
    }
    eye.observe(talk);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      over = true;
      eye.disconnect();
      document.removeEventListener("visibilitychange", hidden);
      // Motion off brings every voice back. A page that is left needs nothing.
      if (isLive() || !one.current) return;
      one.current = false;
      reshape(() => {
        setFolded(false);
        setHeard(null);
        setNear(false);
      });
    };
  }, []);
  useLiquid(box, start);
  // With motion off, nothing was read above. A later switch must not go back to an old place.
  useEffect(() => {
    restored = true;
  }, []);

  // The kept place, not window.scrollY: html scrolls smoothly, so the browser may still be on its
  // way there. The jump ends that scroll. The second one takes back what its last step still added.
  useLayoutEffect(() => {
    const top = returnTo.current;
    if (!folded || top === null) return;
    returnTo.current = null;
    const jump = () => window.scrollTo({ top, behavior: "instant" });
    jump();
    requestAnimationFrame(() => requestAnimationFrame(jump));
  }, [folded]);

  useEffect(() => {
    const leave = () => keep({ folded, at: shown, held, y: window.scrollY });
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [folded, shown, held]);

  const chips = folded && count > 1;
  const list = voices.map((v) => `${v.id} ${v.name}`).join();
  useEffect(() => {
    const row = who.current;
    if (!chips || !row) return;
    const made = pill(row, () => row.querySelector(":scope > .opt[aria-pressed=true]"), {
      dive: true,
    });
    marker.current = made;
    made.go(true);
    return () => {
      made.off();
      marker.current = null;
    };
  }, [chips, list]);
  useEffect(() => marker.current?.go(), [shown]);

  return (
    <div
      ref={box}
      // Constant: the watcher of ".rise" adds a class of its own.
      className="voices rise"
      data-folded={folded || undefined}
      data-held={held || undefined}
      data-near={near || undefined}
      data-say={heard === null ? undefined : heard ? "said" : "wait"}
      data-tock={turn ? turn % 2 : undefined}
      style={{ "--read": `${voices[shown]?.seconds}s` } as CSSProperties}
      onAnimationEnd={(e) => {
        if (!e.animationName.startsWith("voice-time-")) return;
        if (e.target === who.current?.querySelector(".pill .time")) show((shown + 1) % count);
      }}
    >
      <div className="talk" aria-live={held ? "polite" : "off"}>
        {voices.map((v, i) => (
          <div
            key={v.id}
            className="say"
            data-on={(folded && i === shown) || undefined}
            inert={folded && i !== shown}
          >
            {v.voice}
          </div>
        ))}
      </div>
      {chips && (
        <div className="who-row">
          <div
            ref={who}
            className="choices sift who"
            role="group"
            aria-label="Choose whose words to read"
          >
            {voices.map((v, i) => (
              <button
                key={v.id}
                type="button"
                className="opt"
                aria-pressed={i === shown}
                onClick={() => choose(i)}
              >
                <i className="time" />
                <span>{v.name}</span>
              </button>
            ))}
          </div>
          <span className="turn">
            <button
              type="button"
              className="wet"
              aria-label="Testimonial before"
              onClick={() => choose((shown - 1 + count) % count)}
            >
              <ArrowLeft className="i" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="wet"
              aria-label="Next testimonial"
              onClick={() => choose((shown + 1) % count)}
            >
              <ArrowRight className="i" aria-hidden="true" />
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
