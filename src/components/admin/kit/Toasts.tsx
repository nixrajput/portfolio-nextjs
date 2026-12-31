"use client";

import { useEffect, useRef } from "react";
import { CircleCheck, X } from "lucide-react";
import { store } from "./store";

type Toast = { id: number; text: string; undo?: () => unknown };

const shown = store<Toast | null>(null);
const heard = store("");
let count = 0;

/** A short word that a change worked. With "undo" it stands 10 s, else 4 s. */
export const toast = (text: string, undo?: () => unknown) => shown.set({ id: ++count, text, undo });

/** Tells a screen reader what happens on the screen. */
export const say = (text: string) => heard.set(text);

const close = () => shown.set(null);

function Message({ text, undo }: Toast) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef({ mouse: false, focus: false });
  const ms = undo ? 10_000 : 4_000;

  const later = () => {
    clearTimeout(timer.current);
    if (!held.current.mouse && !held.current.focus) timer.current = setTimeout(close, ms);
  };
  const hold = (who: "mouse" | "focus", on: boolean) => {
    held.current[who] = on;
    later();
  };
  useEffect(() => {
    later();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each message
  }, []);

  return (
    <div
      className="toast"
      onPointerEnter={() => hold("mouse", true)}
      onPointerLeave={() => hold("mouse", false)}
      onFocus={() => hold("focus", true)}
      onBlur={() => hold("focus", false)}
    >
      <CircleCheck className="i" aria-hidden />
      <span>{text}</span>
      {undo ? (
        <button
          type="button"
          className="undo"
          onClick={() => {
            close();
            undo();
          }}
        >
          Undo
        </button>
      ) : null}
      <button type="button" className="shut" aria-label="Close this message" onClick={close}>
        <X className="i" aria-hidden />
      </button>
    </div>
  );
}

/** The outlet. AdminShell holds the only one. */
export function Toasts() {
  const now = shown.use();
  const words = heard.use();
  return (
    <>
      <div id="toasts" role="status">
        {now ? <Message key={now.id} {...now} /> : null}
      </div>
      <p className="vh" id="say" role="status">
        {words}
      </p>
    </>
  );
}
