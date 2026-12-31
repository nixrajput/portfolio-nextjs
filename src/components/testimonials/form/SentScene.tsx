import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { useEffect, useId, useRef, type ElementType } from "react";
import { run, stop } from "@/lib/liquid/clock";
import { blob, pathOf, type Point } from "@/lib/liquid/outline";
import { isLive } from "@/lib/look";

const { abs, atan2, cos, hypot, max, min, sign, sin, PI } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** The drop of the logo jumps, falls back on the N and splashes (styles/bar.css). */
function hop(logo: HTMLElement | null) {
  logo?.classList.add("hop");
  setTimeout(() => logo?.classList.remove("hop"), 760);
}

/**
 * The card becomes a drop, and the drop carries it away to the logo. "moved" comes when the card is
 * gone, at once without motion. The return value ends the flight early.
 */
export function carry(card: HTMLElement, button: HTMLElement, moved: () => void): () => void {
  if (!isLive()) {
    moved();
    return () => {};
  }
  const H = innerHeight;
  const rect = card.getBoundingClientRect();
  const seen = rect.width > 0 && rect.bottom > 80 && rect.top < H - 80;
  // On a phone the card can lie above the screen. Then the drop starts from the button.
  const from = seen ? rect : button.getBoundingClientRect();
  const top = max(from.top, -40);
  const bottom = min(from.bottom, H + 40);
  const cx = (from.left + from.right) / 2;
  const cy = (top + bottom) / 2;
  const w = from.width / 2;
  const h = (bottom - top) / 2;
  const rad = min(28, h);
  // The card itself, as 72 points.
  const home: Point[] = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 2 * PI;
    const dx = sin(a);
    const dy = -cos(a);
    const k = min(w / max(abs(dx), 1e-6), h / max(abs(dy), 1e-6));
    let x = dx * k;
    let y = dy * k;
    const ox = abs(x) - (w - rad);
    const oy = abs(y) - (h - rad);
    if (ox > 0 && oy > 0) {
      const q = rad / hypot(ox, oy);
      if (q < 1) {
        x = sign(x) * (w - rad + ox * q);
        y = sign(y) * (h - rad + oy * q);
      }
    }
    return [cx + x, cy + y];
  });
  const mark = document.querySelector(".bar .logo .n")?.getBoundingClientRect();
  const tx = mark ? mark.left + 21 : cx;
  const ty = mark ? mark.top + 9 : 0;
  const size = clamp(min(w, h) * 0.34, 30, 58);
  const place = (u: number): Point => {
    const e = smooth(u) * 0.35 + u ** 2.2 * 0.65;
    return [mix(cx, tx, e), mix(cy, ty, e) - sin(PI * u) * min(80, H * 0.09)];
  };

  const away = Object.assign(document.createElement("div"), { className: "away" });
  away.setAttribute("aria-hidden", "true");
  away.style.opacity = "0";
  document.body.append(away);

  const start = performance.now();
  let gone = false;
  let old: Point = [cx, cy];
  const task = () => {
    // Not the dt of the clock: it stops at 0.05 s, so with few frames the thanks would come late.
    const t = (performance.now() - start) / 1000;
    const a = smooth(part(t, 0.1, 0.62));
    const u = part(t, 0.66, 1.3);
    away.style.opacity = String(part(t, 0, 0.14));
    if (t > 0.14) (seen ? card : button).style.visibility = "hidden";
    let points: Point[];
    if (u <= 0) {
      const drop = blob(cx, cy, size, { spin: t * 2, ph: t * 9, wave: 7 * sin(PI * a) });
      points = home.map((q, i) => [mix(q[0], drop[i][0], a), mix(q[1], drop[i][1], a)]);
    } else {
      const [x, y] = place(u);
      const dir = atan2(x - old[0], y - old[1]);
      old = [x, y];
      const tail = clamp(u * 5) * (1 - part(u, 0.9, 1));
      points = blob(x, y, mix(size, 5, u ** 0.8), { spin: t * 2, tail, dir });
    }
    away.style.clipPath = `path("${pathOf(points)}")`;
    if (t > 0.8 && !gone) {
      gone = true;
      moved();
    }
    if (u < 1) return true;
    away.remove();
    hop(document.querySelector<HTMLElement>(".bar .logo"));
    return false;
  };
  run(task);
  return () => {
    stop(task);
    away.remove();
  };
}

/** The drop with the tick. */
function Mark() {
  const id = useId();
  return (
    <svg className="done-drop" viewBox="0 0 96 112" width="96" height="112" aria-hidden>
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--brand-deep)" />
        <stop offset="1" stopColor="var(--brand-fill)" />
      </linearGradient>
      <path d="M48 3c5 18 38 34 38 65a38 38 0 0 1-76 0C10 37 43 21 48 3z" fill={`url(#${id})`} />
      <path
        className="tick"
        d="M31 69l12 12 23-26"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const STEPS = [
  ["Sent", "Just now"],
  ["Nikhil reads it", "Usually within a day or two"],
  ["On the site", "After he approves it"],
];

/** The thanks after sending, or, in a dialog that is opened again, the word that one was sent. */
export function SentScene({
  already,
  dialog,
  onAnother,
}: {
  already: boolean;
  dialog: boolean;
  onAnother(): void;
}) {
  const Title: ElementType = dialog ? Dialog.Title : "h1";
  const title = useRef<HTMLHeadingElement>(null);

  // The form and its focused button are gone. In the dialog that opens here, the dialog focuses.
  useEffect(() => {
    if (already) return;
    const scroll = title.current!.closest(".share-scroll");
    if (scroll) scroll.scrollTop = 0;
    else window.scrollTo({ top: 0, behavior: "instant" });
    title.current!.focus({ preventScroll: true });
  }, [already]);

  const back = "btn primary lg lit";
  return (
    <section className="done">
      <Mark />
      <Title ref={title} className="done-title" tabIndex={-1} data-title="">
        {already ? "You already sent one" : "Thank you - truly"}
      </Title>
      {already ? (
        <p className="soft">
          Your testimonial reached Nikhil. He reads every one himself, usually within a day or two,
          and then it appears on the site.
        </p>
      ) : (
        <>
          <p className="big">Your words mean a lot.</p>
          <p className="soft">
            I read every testimonial myself before it goes live. Once I&apos;ve had a chance to
            review yours, it will appear right here on the site - usually within a day or two.
          </p>
          <ol className="next">
            {STEPS.map(([step, when], i) => (
              <li key={step} className={i ? undefined : "now"}>
                <i aria-hidden />
                <b>{step}</b>
                <span>{when}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="acts">
        {dialog ? (
          <Dialog.Close className={back}>
            <span>Back to the site</span>
          </Dialog.Close>
        ) : (
          <Link href="/#testimonials" className={back}>
            <span>Back to the site</span>
          </Link>
        )}
        {already && (
          <button type="button" className="btn lg secondary wet" onClick={onAnother}>
            Write another one
          </button>
        )}
      </div>
    </section>
  );
}
