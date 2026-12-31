"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { cn } from "@/utils/cn";
import { gradientButtonBase } from "@/components/admin/styles";
import { useSaving } from "@/components/admin/ActionForm";
import { serialize } from "@/components/admin/serialize";

/**
 * Disabled until the form differs from how it rendered. Reaches the form through the button's own
 * `form` property rather than a provider, so any admin form gets this by swapping the button.
 * Fields writing a hidden input from JS must dispatch a bubbling `input` - see useAnnounceValue.
 */
export function SubmitButton({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  const clean = useRef("");
  const saving = useSaving();

  const attach = useCallback((button: HTMLButtonElement | null) => {
    const form = button?.form;
    if (!form) return;
    clean.current = serialize(form);
    const check = () => setDirty(serialize(form) !== clean.current);
    // What was saved is the new baseline, so the button settles back to disabled. A save that failed
    // sends no "saved", so the button stays ready for another try.
    const rebase = (e: Event) => {
      clean.current = (e as CustomEvent<string>).detail;
      check();
    };
    form.addEventListener("input", check);
    form.addEventListener("change", check);
    form.addEventListener("saved", rebase);
    return () => {
      form.removeEventListener("input", check);
      form.removeEventListener("change", check);
      form.removeEventListener("saved", rebase);
    };
  }, []);

  return (
    <button
      ref={attach}
      type="submit"
      disabled={!dirty || saving}
      aria-busy={saving}
      className={cn(
        gradientButtonBase,
        "w-full px-4 py-2.5",
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:before:opacity-60",
      )}
    >
      {saving ? "Saving" : children}
    </button>
  );
}
