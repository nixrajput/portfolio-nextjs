/* The way to the top: a drop that fills as the page goes down. Footer draws it, Bar starts it,
 * and contact.css says with "--float" where it has no free margin of its own. */
import { isLive } from "@/lib/look";

const { abs, max, min, sin, PI } = Math;
/** With --float it goes away after this long without a scroll. */
const REST = 2500;

export function watchUp(): () => void {
  let button: HTMLElement | null = null;
  // All in px of the page, read on a change of size only, so that a scroll reads no size.
  let from = Infinity;
  let deep = Infinity;
  let footer = Infinity;
  let screen = 0;
  let length = 1;
  let middle = 0;
  let float = false;
  let lastY = window.scrollY;
  let upward = false;
  let rest = 0;

  const held = () => button!.matches(":hover, :focus-visible");

  const paint = () => {
    // Asked each time: React can put a new element there.
    button = document.querySelector<HTMLElement>(".up");
    if (!button) return;
    const y = window.scrollY;
    const lift = float ? max(0, y + screen - footer - 32) : 0;
    // A button that goes away would take the focus of the keyboard with it.
    const focused = button.matches(":focus-visible");
    button.classList.toggle("on", focused || (y > from && (upward || !float)));
    button.classList.toggle("deep", y + middle - lift > deep);
    // Over the footer it rides on top of it, so that it covers no line.
    button.style.translate = lift ? `0 ${-lift}px` : "";
    const full = held() ? 1 : min(1, y / length);
    // The surface is a small wave that moves with the page. An empty or a full drop is level.
    const wave = 2.5 * max(0, min(1, full * 12, (1 - full) * 12));
    const surface = Array.from({ length: 13 }, (_, i) => {
      const dy = wave * sin((i * PI) / 4 + y / 40);
      return `${((i * 100) / 12).toFixed(1)}% calc(${((1 - full) * 100).toFixed(1)}% + ${dy.toFixed(1)}px)`;
    });
    button.querySelector<HTMLElement>(".liquid")!.style.clipPath =
      `polygon(${surface.join()},100% 101%,0% 101%)`;
  };

  const measure = () => {
    button = document.querySelector<HTMLElement>(".up");
    if (!button) return;
    const at = (el: Element | null) =>
      el ? el.getBoundingClientRect().top + window.scrollY : Infinity;
    screen = window.innerHeight;
    length = max(1, document.documentElement.scrollHeight - screen);
    const style = getComputedStyle(button);
    float = style.getPropertyValue("--float").trim() === "1";
    middle = screen - parseFloat(style.bottom) - button.offsetHeight / 2;
    footer = at(document.querySelector(".site-foot"));
    // Below the wave at the top of the contact section all is in the brand colour.
    deep = min(footer, at(document.getElementById("contact")) + 50);
    // It shows when section 2, or without it the first screen, has all but left the screen.
    const first = document.getElementById("drop") ?? document.getElementById("hero");
    if (first) from = first.getBoundingClientRect().bottom + window.scrollY - screen * 0.3;
    paint();
  };

  const scrolled = () => {
    const y = window.scrollY;
    if (abs(y - lastY) > 4) {
      upward = y < lastY;
      lastY = y;
    }
    clearTimeout(rest);
    if (float)
      rest = window.setTimeout(() => {
        if (!button || held()) return;
        upward = false;
        paint();
      }, REST);
    paint();
  };

  // Hover and focus fill the drop. A frame later, when the state of the element is the new one.
  const touched = (event: Event) => {
    if ((event.target as Element).closest?.(".up")) requestAnimationFrame(paint);
  };

  const clicked = (event: MouseEvent) => {
    const link = (event.target as Element).closest?.(".up");
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
    upward = false;
    if (!isLive()) return;
    link.classList.add("go");
    setTimeout(() => link.classList.remove("go"), 700);
  };

  const states = ["pointerover", "pointerout", "focusin", "focusout"];
  states.forEach((type) => document.addEventListener(type, touched));
  document.addEventListener("click", clicked, true);
  const eye = new ResizeObserver(measure);
  eye.observe(document.body);
  measure();
  addEventListener("scroll", scrolled, { passive: true });
  addEventListener("resize", measure);
  return () => {
    clearTimeout(rest);
    eye.disconnect();
    states.forEach((type) => document.removeEventListener(type, touched));
    document.removeEventListener("click", clicked, true);
    removeEventListener("scroll", scrolled);
    removeEventListener("resize", measure);
  };
}
