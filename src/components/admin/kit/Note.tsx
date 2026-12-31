"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { CircleAlert, EyeOff, Info } from "lucide-react";
import { store } from "./store";

export type NoteProps = {
  title?: string;
  text: ReactNode;
  tone?: "bad" | "warn" | "info";
  /** Shows the button "Try again". */
  again?: () => void;
  action?: ReactNode;
};

const ICONS = { bad: CircleAlert, warn: EyeOff, info: Info };

/** A message that stays where the problem is. A "bad" one is announced at once. */
export function Note({ title, text, tone = "bad", again, action }: NoteProps) {
  const Icon = ICONS[tone];
  return (
    <div className={`note ${tone}`} role={tone === "bad" ? "alert" : undefined}>
      <Icon className="i" aria-hidden />
      <div>
        {title ? <strong>{title}</strong> : null}
        {text}
      </div>
      {action}
      {again ? (
        <button type="button" className="btn secondary wet" onClick={again}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

const onTop = store<NoteProps | null>(null);

/** The one note at the top of the page, for a change that has no form of its own. */
export const pageNote = (note: NoteProps | null) => onTop.set(note);

/** The outlet. AdminShell holds the only one. Another page starts without a note. */
export function PageNote() {
  const note = onTop.use();
  const path = usePathname();
  useEffect(() => () => pageNote(null), [path]);
  if (!note) return null;
  const { again } = note;
  return (
    <div className="page-note">
      <Note
        {...note}
        again={
          again &&
          (() => {
            pageNote(null);
            again();
          })
        }
      />
    </div>
  );
}
