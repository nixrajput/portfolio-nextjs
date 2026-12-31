"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { Logo } from "@/components/brand/Logo";
import type { SocialRow } from "@/components/home/Contact";
import { isLive } from "@/lib/look";
import { spreadFrom } from "@/lib/liquid/spread";
import { AppearanceMenu, LookIcon, placeOf } from "./AppearanceMenu";
import { MenuOverlay, type MenuSection } from "./MenuOverlay";
import "@/styles/bar.css";

const SECTIONS: MenuSection[] = [
  { id: "hero", label: "Home" },
  { id: "about", label: "About" },
  { id: "skills", label: "Skills" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "services", label: "Services" },
  { id: "testimonials", label: "Testimonials" },
  { id: "faq", label: "FAQ" },
  { id: "contact", label: "Contact" },
];

/** To a section at once. What is then on the screen must not wait to come in. */
function jumpTo(el: Element) {
  el.scrollIntoView({ behavior: "instant", block: "start" });
  Array.from(document.querySelectorAll(".rise.wait"))
    .filter((rise) => rise.getBoundingClientRect().top < innerHeight)
    .forEach((rise) => rise.classList.remove("wait"));
}

/** The drop of the logo jumps, falls back on the N and splashes. */
function hop(logo: HTMLElement) {
  if (!isLive()) return;
  logo.classList.remove("hop");
  void logo.offsetWidth;
  logo.classList.add("hop");
  clearTimeout(Number(logo.dataset.done));
  logo.dataset.done = String(setTimeout(() => logo.classList.remove("hop"), 760));
}

const menuMark = (
  <>
    <span className="words" aria-hidden>
      <span>Menu</span>
      <span>Close</span>
    </span>
    <span className="bars" aria-hidden>
      <i />
      <i />
    </span>
  </>
);

/**
 * The bar, the full-screen menu and the jumps to a section. The classes "on", "open" and "clear"
 * of ".bar" are set by hand, so its className must stay constant.
 */
export function Bar({
  tagline,
  socials,
  hidden,
}: {
  tagline: string | null;
  socials: SocialRow[];
  hidden: string[];
}) {
  // A new list only when other sections are hidden: the pill of the menu is made anew with it.
  const off = hidden.join();
  const list = useMemo(() => SECTIONS.filter((s) => !off.split(",").includes(s.id)), [off]);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("hero");
  const bar = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const after = useRef<(() => void) | null>(null);
  const isOpen = useRef(open);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    isOpen.current = open;
    bar.current!.classList.toggle("open", open);
  }, [open]);

  useEffect(() => {
    const coarse = matchMedia("(pointer: coarse)");
    let from = Infinity;
    let lastY = window.scrollY;
    let upward = false;
    // On mount too: a reload can restore a place in mid page without a scroll event.
    // Not "current!": a scroll can come after React took the ref, before this effect ends.
    const scrolled = () => {
      const y = window.scrollY;
      bar.current?.classList.toggle("on", y > 10);
      if (Math.abs(y - lastY) > 4) {
        upward = y < lastY;
        lastY = y;
      }
      // On touch the way to the top shows only on the way up, so that it does not lie over text.
      document
        .querySelector(".up")
        ?.classList.toggle("on", y > from && (upward || !coarse.matches));
    };
    // It shows when section 2, or without it the first screen, has all but left the screen.
    const measure = () => {
      const end = document.getElementById("drop") ?? document.getElementById("hero");
      if (end) from = end.getBoundingClientRect().bottom + window.scrollY - innerHeight * 0.3;
      scrolled();
    };
    const eye = new ResizeObserver(measure);
    eye.observe(document.body);
    measure();
    addEventListener("scroll", scrolled, { passive: true });
    addEventListener("resize", measure);
    return () => {
      eye.disconnect();
      removeEventListener("scroll", scrolled);
      removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.<HTMLElement>('a[href^="#"]');
      if (!link || e.defaultPrevented || e.button) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const hash = link.getAttribute("href")!;
      const target = document.getElementById(hash.slice(1));
      if (!target) {
        // A section without content renders nothing. Its link still closes the menu.
        if (isOpen.current) setOpen(false);
        return;
      }
      // In the capture phase, so that next/link sees it and leaves the click alone.
      e.preventDefault();
      if (location.hash !== hash) history.pushState(null, "", hash);
      const land = () => {
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      };
      if (isOpen.current) {
        jumpTo(target);
        after.current = land;
        setOpen(false);
        return;
      }
      const far = Math.abs(target.getBoundingClientRect().top) >= innerHeight * 1.1;
      const logo = link.matches(".logo");
      if (logo) {
        const scope = link.closest(".bar") ? ".bar" : "footer";
        document.querySelectorAll<HTMLElement>(`${scope} .logo`).forEach(hop);
        if (window.scrollY < 4) return;
      }
      const from = placeOf(e, link);
      const go = () => {
        if (!far && isLive()) target.scrollIntoView({ behavior: "smooth" });
        else spreadFrom(...from, () => jumpTo(target));
        land();
      };
      // The logo jumps first, then the page goes.
      if (logo && far && isLive()) setTimeout(go, 410);
      else go();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const toggle = () => {
    // The current section is the last one whose top has passed 40 % of the screen.
    if (!open)
      setCurrent(
        list.findLast((s) => {
          const el = document.getElementById(s.id);
          return el && el.getBoundingClientRect().top <= innerHeight * 0.4;
        })?.id ?? "hero",
      );
    setOpen(!open);
  };

  // The white copy lies over the bar, so it has to show the focus ring too.
  const ring = (e: FocusEvent, on: boolean) => {
    const copy = bar.current!.querySelector(`[data-twin="${e.target.id}"]`);
    copy?.classList.toggle("ringed", on && e.target.matches(":focus-visible"));
  };

  const skip = list.find((s) => s.id !== "hero");
  const motto = tagline && (
    <span className="motto">
      <i aria-hidden>✦</i>
      <span>{tagline}</span>
    </span>
  );

  return (
    <div>
      {skip && (
        <a className="skip" href={`#${skip.id}`}>
          Skip to content
        </a>
      )}
      <nav
        ref={bar}
        className="bar"
        aria-label="Primary"
        onFocus={(e) => ring(e, true)}
        onBlur={(e) => ring(e, false)}
      >
        <div className="ground" aria-hidden />
        <div className="row wrap">
          <a className="logo" href="#hero" aria-label="Home">
            <Logo />
          </a>
          {motto}
          <span className="tools">
            <AppearanceMenu />
            <button
              ref={button}
              type="button"
              id="menu-btn"
              className="menu-btn wet"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="site-menu"
              onClick={toggle}
            >
              {menuMark}
            </button>
          </span>
        </div>
        <div className="dip" aria-hidden inert>
          <i className="tint" />
          <div className="row wrap">
            <span className="logo">
              <Logo />
            </span>
            {motto}
            <span className="tools">
              <span className="round" data-twin="look">
                <LookIcon />
              </span>
              <span className="menu-btn" data-twin="menu-btn">
                {menuMark}
              </span>
            </span>
          </div>
        </div>
      </nav>
      <MenuOverlay
        open={open}
        onClose={close}
        button={button}
        after={after}
        sections={list}
        current={current}
        socials={socials}
        tagline={tagline}
      />
    </div>
  );
}
