"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useMounted } from "@/hooks/useMounted";
import { usePalette } from "@/hooks/usePalette";
import { isLive, onMotion, setMotion } from "@/lib/look";
import { pill } from "@/lib/liquid/pill";
import { spreadFrom } from "@/lib/liquid/spread";
import { PALETTES } from "@/lib/palettes";

const MODES = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "system", label: "System", Icon: Monitor },
] as const;

/** The icon of the chosen theme. The bar shows it twice. */
export function LookIcon() {
  const { theme } = useTheme();
  const mounted = useMounted();
  const { Icon } = MODES.find((m) => mounted && m.id === theme) ?? MODES[2];
  return <Icon className="i" aria-hidden />;
}

/** Where a click happened. A click from the keyboard has no place, then the middle of the element. */
export function placeOf(e: { clientX: number; clientY: number }, el: Element): [number, number] {
  if (e.clientX || e.clientY) return [e.clientX, e.clientY];
  const box = el.getBoundingClientRect();
  return [box.left + box.width / 2, box.top + box.height / 2];
}

const pressed = (box: Element) => box.querySelector(":scope > .opt[aria-pressed=true]");

function under(el: Element, { clientX: x, clientY: y }: globalThis.MouseEvent) {
  const box = el.getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

/** The button of the bar and its panel: theme, brand palette and the switch for motion. */
export function AppearanceMenu() {
  const { theme, setTheme } = useTheme();
  const { palette, setPalette } = usePalette();
  const mounted = useMounted();
  const live = useSyncExternalStore(onMotion, isLive, () => true);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const modes = useRef<HTMLDivElement>(null);
  const pals = useRef<HTMLDivElement>(null);
  const pills = useRef<ReturnType<typeof pill>[]>([]);

  useEffect(() => {
    pills.current = [modes, pals].map((ref) => pill(ref.current!, () => pressed(ref.current!)));
    return () => pills.current.forEach((p) => p.off());
  }, []);

  // The pill follows the choice. It jumps there when the panel opens or motion goes off.
  useEffect(() => pills.current.forEach((p) => p.go(true)), [open, mounted, live]);
  useEffect(() => pills.current.forEach((p) => p.go()), [theme, palette]);

  useEffect(() => {
    if (!open) return;
    const from = window.scrollY;
    const outside = (e: globalThis.MouseEvent) => {
      const at = e.target as Node;
      if (panel.current!.contains(at) || button.current!.contains(at)) return;
      // While colours spread, every engine gives the pointer to <html>. So the place decides.
      const own = [panel.current!, button.current!];
      if (at !== document.documentElement || !own.some((el) => under(el, e))) return setOpen(false);
      if (e.type !== "click") return;
      const { clientX, clientY } = e;
      // A scrolled panel clips its options, their boxes do not.
      const shown = under(panel.current!, e)
        ? [...panel.current!.querySelectorAll("button")]
        : [button.current!];
      shown
        .find((el) => under(el, e))
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY }));
    };
    const scrolled = () => Math.abs(window.scrollY - from) > 8 && setOpen(false);
    // Taken in the capture phase, so that the menu below does not close with the same key.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      button.current!.focus();
    };
    // "click" too: a button pressed from the keyboard sends no pointerdown.
    document.addEventListener("pointerdown", outside);
    document.addEventListener("click", outside);
    document.addEventListener("keydown", key, true);
    addEventListener("scroll", scrolled, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", key, true);
      removeEventListener("scroll", scrolled);
    };
  }, [open]);

  const chooseTheme = (id: string) => (e: MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement;
    const dark =
      id === "dark" || (id === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    // next-themes puts the class on <html> in an effect. flushSync runs it before it returns.
    const change = () => flushSync(() => setTheme(id));
    if (dark === root.classList.contains("dark")) change();
    else spreadFrom(...placeOf(e, e.currentTarget), change);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        id="look"
        className="round wet"
        aria-label="Appearance settings"
        aria-expanded={open}
        aria-controls="looks"
        onClick={() => setOpen((o) => !o)}
      >
        <LookIcon />
      </button>
      <div
        ref={panel}
        id="looks"
        className={open ? "looks open" : "looks"}
        role="group"
        aria-label="Appearance settings"
      >
        <p className="cap" id="cap-theme">
          Theme
        </p>
        <div ref={modes} className="choices modes" role="group" aria-labelledby="cap-theme">
          {MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className="opt"
              aria-pressed={mounted && theme === id}
              onClick={chooseTheme(id)}
            >
              <Icon className="i" aria-hidden />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <p className="cap" id="cap-pal">
          Brand palette
        </p>
        <div ref={pals} className="choices pals" role="group" aria-labelledby="cap-pal">
          {PALETTES.map(({ id, label, ramp: [a, b, c] }) => (
            <button
              key={id}
              type="button"
              className="opt"
              aria-pressed={palette === id}
              onClick={(e) => {
                if (palette !== id)
                  spreadFrom(...placeOf(e, e.currentTarget), () => flushSync(() => setPalette(id)));
              }}
            >
              <i
                aria-hidden
                className="swatch"
                style={{
                  background: `linear-gradient(90deg,${a} 33%,${b} 33% 66%,${c} 66%)`,
                }}
              />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="switch"
          role="switch"
          aria-checked={live}
          onClick={() => setMotion(!isLive())}
        >
          <span>Animations</span>
          <i className="knob" aria-hidden>
            <i />
          </i>
        </button>
      </div>
    </>
  );
}
