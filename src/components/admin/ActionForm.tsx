"use client";

import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { answerOf, MESSAGES, type ActionResult, type Failure } from "@/lib/admin-error";
import { Note } from "./kit/Note";
import { toast } from "./kit/Toasts";
import { serialize } from "./serialize";

const Saving = createContext(false);
/** True while the form around is saving. */
export const useSaving = () => useContext(Saving);

/**
 * A form that saves with a server action and keeps what was typed when that fails. Not the
 * "action" of <form>: React empties a form after its action, also after one that failed.
 */
export function ActionForm({
  action,
  what,
  done = "Changes saved",
  onSaved,
  className,
  children,
}: {
  action: (data: FormData) => Promise<ActionResult | void>;
  /** For the title of the note, like "your profile". */
  what: string;
  done?: string;
  onSaved?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const sent = serialize(form);
    setSaving(true);
    setFailure(null);
    const result = await answerOf(() => action(data));
    setSaving(false);
    if (!result.ok) return setFailure(result);
    // SubmitButton takes what was sent as the new start.
    form.dispatchEvent(new CustomEvent("saved", { detail: sent }));
    toast(done);
    onSaved?.();
  }

  const text = (f: Failure) => {
    if (f.kind === "offline") return "You are offline. Your changes are still here.";
    if (f.kind === "signed-out") return "You are signed out. Your changes are still here.";
    return f.kind === "gone" ? MESSAGES.gone : f.message;
  };

  return (
    <Saving.Provider value={saving}>
      <form onSubmit={submit} className={className}>
        {failure ? (
          <div className="form-note">
            <Note
              title={`We couldn't save ${what}`}
              text={text(failure)}
              action={
                failure.kind === "signed-out" ? (
                  // A new tab, so that what was typed stays here.
                  <a className="btn secondary wet" href="/login" target="_blank" rel="noopener">
                    Login with GitHub
                  </a>
                ) : null
              }
            />
          </div>
        ) : null}
        {children}
      </form>
    </Saving.Provider>
  );
}
