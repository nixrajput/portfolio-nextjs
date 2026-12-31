"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { store } from "./store";

export type Act = {
  key: string;
  label: string;
  look: "primary" | "secondary" | "danger";
  /** The button is a link that opens in a new tab. */
  href?: string;
};
export type Question = { title: string; text: string; acts: Act[] };

const open = store<(Question & { id: number; answer: (key: string) => void }) | null>(null);
let count = 0;

/** The safe answer is the last one. Escape gives it, and it has the focus first. */
const safe = (question: Question) => question.acts[question.acts.length - 1]!.key;

/** A question that has to be answered. It resolves with the key of the chosen button. */
export function ask(question: Question): Promise<string> {
  const before = open.get();
  before?.answer(safe(before));
  return new Promise((resolve) => {
    open.set({
      ...question,
      id: ++count,
      answer(key) {
        open.set(null);
        resolve(key);
      },
    });
  });
}

/** The session ended in the middle of the work. The login runs in a new tab, so nothing is lost. */
export const askSignedOut = () =>
  ask({
    title: "You are signed out",
    text: "Your changes are still here. Log in again to go on.",
    acts: [
      { key: "in", label: "Login with GitHub", look: "primary", href: "/login" },
      { key: "later", label: "Not now", look: "secondary" },
    ],
  });

const LOOK = { primary: "primary lit", secondary: "secondary wet", danger: "danger" };

/** A dialog of the browser over the whole screen, so nothing below can be reached. */
export function Modal({
  onCancel,
  children,
  ...props
}: {
  onCancel: () => void;
  children: ReactNode;
  className?: string;
  role?: "alertdialog";
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const from = document.activeElement as HTMLElement | null;
    // jsdom has no showModal.
    if (dialog.showModal) dialog.showModal();
    else dialog.open = true;
    dialog.querySelector<HTMLElement>("[data-first]")?.focus();
    document.documentElement.classList.add("locked");
    return () => {
      dialog.close?.();
      document.documentElement.classList.remove("locked");
      from?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      {...props}
      // The key itself: a browser lets a page refuse "cancel" only a few times, then it closes.
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onCancel();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <div className="veil" />
      {children}
    </dialog>
  );
}

/**
 * Safari does not focus a button or a link that the mouse clicks, as other browsers do. Without the
 * focus on it, a dialog cannot give it back, and a deleted card does not send it to the heading.
 */
function focusClicked(e: MouseEvent) {
  const el = (e.target as Element).closest?.<HTMLElement>("button, a[href]");
  // Enter in a field also clicks the submit button, and the focus stays in the field.
  const byEnter = !e.detail && el?.matches("[type=submit]");
  if (el && !byEnter) el.focus({ preventScroll: true });
}

/** The outlet. AdminShell holds the only one. */
export function Ask() {
  const question = open.use();
  const id = useId();
  useEffect(() => {
    // On the window, so that it runs before the click of useDirtyForm on the document.
    addEventListener("click", focusClicked, true);
    return () => removeEventListener("click", focusClicked, true);
  }, []);
  if (!question) return null;
  const { title, text, acts, answer } = question;
  // A new question is a new dialog, so its own safe button gets the focus.
  return (
    <Modal
      key={question.id}
      role="alertdialog"
      aria-labelledby={`${id}t`}
      aria-describedby={`${id}d`}
      onCancel={() => answer(safe(question))}
    >
      <div className="win small">
        <h2 id={`${id}t`}>{title}</h2>
        <p id={`${id}d`}>{text}</p>
        <div className="acts">
          {acts.map(({ key, label, look, href }) => {
            const props = {
              className: `btn ${LOOK[look]}`,
              "data-first": key === safe(question) ? true : undefined,
              onClick: () => answer(key),
              children: label,
            };
            return href ? (
              <a key={key} {...props} href={href} target="_blank" rel="noopener" />
            ) : (
              <button key={key} {...props} type="button" />
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
