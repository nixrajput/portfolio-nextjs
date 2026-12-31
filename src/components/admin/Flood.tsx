"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { WELCOME_COOKIE } from "./welcome";

const MARK = "data-first-load";

/**
 * Stands in the fallback of the first page after the login. React does not start the scripts of a
 * fallback that still waits for the server, so this is only a mark that <Flood> looks for.
 */
export const Waiting = () => <span hidden {...{ [MARK]: "" }} />;

const waiting = () => document.querySelector(`[${MARK}]`) !== null;

/**
 * The liquid with the logo: only on the first load after the login, and only if that page takes
 * longer than 400 ms. When the page is there, it runs off.
 */
export function Flood() {
  const [state, setState] = useState<"none" | "in" | "off">("none");
  useEffect(() => {
    if (!document.cookie.includes(`${WELCOME_COOKIE}=1`)) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const eye = new MutationObserver(() => {
      if (waiting()) return;
      eye.disconnect();
      // It stays long enough to be seen, then 500 ms to run off.
      timers.push(
        setTimeout(() => setState("off"), 500),
        setTimeout(() => setState("none"), 1000),
      );
    });
    timers.push(
      setTimeout(
        () => {
          document.cookie = `${WELCOME_COOKIE}=; path=/; max-age=0`;
          if (!waiting()) return;
          setState("in");
          eye.observe(document.body, { childList: true, subtree: true });
        },
        // Counted from the start of the load, not from the start of this script.
        Math.max(0, 400 - performance.now()),
      ),
    );
    return () => {
      eye.disconnect();
      timers.forEach(clearTimeout);
    };
  }, []);
  if (state === "none") return null;
  return (
    <div className={state === "off" ? "flood off" : "flood"} aria-hidden>
      <Logo />
    </div>
  );
}
