"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { store } from "./kit/store";
import { WELCOME_COOKIE } from "./welcome";

const loading = store(false);

/** Stands in the fallback of the first page after the login. */
export function Waiting() {
  useEffect(() => {
    if (!document.cookie.includes(`${WELCOME_COOKIE}=1`)) return;
    loading.set(true);
    return () => {
      document.cookie = `${WELCOME_COOKIE}=; path=/; max-age=0`;
      loading.set(false);
    };
  }, []);
  return null;
}

/** The liquid with the logo: only if that page takes longer than 400 ms. Then it runs off. */
export function Flood() {
  const waiting = loading.use();
  const [state, setState] = useState<"none" | "in" | "off">("none");
  useEffect(() => {
    if (waiting) {
      const timer = setTimeout(() => setState("in"), 400);
      return () => clearTimeout(timer);
    }
    // It stays long enough to be seen, then 500 ms to run off.
    const off = setTimeout(() => setState((s) => (s === "none" ? s : "off")), 500);
    const gone = setTimeout(() => setState("none"), 1000);
    return () => {
      clearTimeout(off);
      clearTimeout(gone);
    };
  }, [waiting]);
  if (state === "none") return null;
  return (
    <div className={state === "off" ? "flood off" : "flood"} aria-hidden>
      <Logo />
    </div>
  );
}
