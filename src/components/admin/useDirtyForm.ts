"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { answerOf, type ActionResult, type Failure } from "@/lib/admin-error";
import { ask, askSignedOut } from "./kit/Ask";
import { serialize } from "./serialize";

export type DirtyState = "clean" | "dirty" | "saving" | "saved" | "failed";

type Guard = {
  what: string;
  save(): Promise<boolean>;
  /** Waits for a save that runs. True: nothing is left to save. */
  settled(): Promise<boolean>;
};
let guard: Guard | null = null;

/** Unsaved changes: save, throw away or stay. False means: stay on the page. */
export async function mayLeave(): Promise<boolean> {
  if (!guard) return true;
  const { what, save, settled } = guard;
  if (await settled()) return true;
  const answer = await ask({
    title: "Leave without saving?",
    text: `Your changes to ${what} are not saved yet.`,
    acts: [
      { key: "save", label: "Save and leave", look: "primary" },
      { key: "lose", label: "Leave without saving", look: "secondary" },
      { key: "stay", label: "Keep editing", look: "secondary" },
    ],
  });
  if (answer === "save") return save();
  if (answer !== "lose") return false;
  guard = null;
  return true;
}

const never = () => () => {};

/**
 * The life of a form: clean, dirty, saving, saved or failed. Take "attach" out, put it on the
 * <form> as its ref, and give the rest to <SaveBar>. A field that JavaScript writes must send a
 * bubbling "input" event (useAnnounceValue), and "discard" has to set back its state. Keep the form
 * "inert" until "ready", because React does not hear what is typed before it starts.
 */
export function useDirtyForm(options: {
  what: string;
  save(): Promise<ActionResult | void>;
  discard?(): void;
}) {
  const [state, setState] = useState<DirtyState>("clean");
  const [failure, setFailure] = useState<Failure | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const clean = useRef("");
  const busy = useRef(false);
  const running = useRef<Promise<boolean> | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const router = useRouter();
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

  const differs = () => !!form.current && serialize(form.current) !== clean.current;

  const save = useCallback((): Promise<boolean> => {
    const run = async () => {
      busy.current = true;
      setState("saving");
      const answer = answerOf(() => latest.current.save());
      const sent = form.current ? serialize(form.current) : "";
      const result = await answer;
      busy.current = false;
      if (result.ok) {
        // What he typed while it saved stays unsaved.
        clean.current = sent;
        setState(differs() ? "dirty" : "saved");
        return true;
      }
      setFailure(result);
      setState("failed");
      if (result.kind === "signed-out") await askSignedOut();
      return false;
    };
    running.current ??= run().finally(() => {
      running.current = null;
    });
    return running.current;
  }, []);

  const attach = useCallback(
    (element: HTMLFormElement | null) => {
      form.current = element;
      if (!element) return;
      // Some browsers put old text back into the fields, and React does not know it.
      element.reset();
      clean.current = serialize(element);
      const check = (e: Event) => {
        if (busy.current || !element.contains(e.target as Node)) return;
        setState((was) => (differs() ? (was === "failed" ? was : "dirty") : "clean"));
      };
      const submit = (e: Event) => {
        e.preventDefault();
        if (differs()) void save();
      };
      // On the window, so that React hears the event first. A new state before that would draw the
      // old text over the typed one.
      addEventListener("input", check);
      addEventListener("change", check);
      element.addEventListener("submit", submit);
      return () => {
        removeEventListener("input", check);
        removeEventListener("change", check);
        element.removeEventListener("submit", submit);
      };
    },
    [save],
  );

  const discard = useCallback(() => {
    form.current?.reset();
    latest.current.discard?.();
    setState("clean");
  }, []);

  const dirty = state === "dirty" || state === "failed";
  // A save that runs can fail.
  const guarded = dirty || state === "saving";

  useEffect(() => {
    if (state !== "saved") return;
    const timer = setTimeout(() => setState("clean"), 2200);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!guarded) return;
    const mine: Guard = {
      what: latest.current.what,
      save,
      async settled() {
        await running.current;
        return !form.current?.isConnected || !differs();
      },
    };
    guard = mine;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    // In the capture phase, so that next/link does not move first.
    // shortcut: the back button of the browser leaves without the question. The App Router has no
    // event that can stop it.
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || e.defaultPrevented || e.button) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const to = new URL(link.href, location.href);
      if (to.origin !== location.origin || to.pathname === location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      void mayLeave().then((go) => go && router.push(to.pathname + to.search + to.hash));
    };
    addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      if (guard === mine) guard = null;
      removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [guarded, save, router]);

  return {
    attach,
    ready,
    dirty,
    state,
    failure,
    what: options.what,
    save,
    discard,
  };
}

export type DirtyForm = Omit<ReturnType<typeof useDirtyForm>, "attach" | "ready">;
