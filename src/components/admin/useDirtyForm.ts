"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { answerOf, type ActionResult, type Failure } from "@/lib/admin-error";
import { ask, askSignedOut } from "./kit/Ask";
import { toastFailure } from "./kit/Toasts";
import { forget, kept, useKeep } from "./kept";
import { serialize } from "./serialize";

export type DirtyState = "clean" | "dirty" | "saving" | "saved" | "failed";

type Guard = {
  what: string;
  save(): Promise<boolean>;
  /** Waits for a save that runs. True: nothing is left to save. */
  settled(): Promise<boolean>;
  lose(): void;
};
let guard: Guard | null = null;

/** Unsaved changes: save, throw away or stay. False means: stay on the page. */
export async function mayLeave(): Promise<boolean> {
  if (!guard) return true;
  const { what, save, settled, lose } = guard;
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
  lose();
  return true;
}

type Save = {
  /** True: it worked. */
  done: Promise<boolean>;
  /** What was sent: the values, and the form as text. */
  now: object;
  clean: string;
  failure?: Failure;
  /** The form is open again, and shows itself how the save ends. */
  here?: boolean;
};
/** The saves that run, by record. A form that opens again waits for the save of the one before. */
const running = new Map<string, Save>();

const never = () => () => {};

/**
 * The life of a form: clean, dirty, saving, saved or failed. Take "attach" out, put it on the
 * <form> as its ref, and give the rest to <SaveBar>. A field that JavaScript writes must send a
 * bubbling "input" event (useAnnounceValue), and "discard" has to set back its state. Keep the form
 * "inert" until "ready", because React does not hear what is typed before it starts, and a form that
 * waits for an older save takes no text.
 */
export function useDirtyForm<T extends object>(options: {
  what: string;
  /** Names the record. Its unsaved text is kept under this name. */
  id: string;
  now: T;
  /** What the server has. */
  base: T;
  /** Puts text back that he typed before he left with the back button. */
  restore(typed: Partial<T>): void;
  save(): Promise<ActionResult | void>;
  /** A save of the form before this one worked: "base" is now what it sent. */
  moved(sent: T): void;
  discard?(): void;
}) {
  const [state, setState] = useState<DirtyState>("clean");
  const [failure, setFailure] = useState<Failure | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const clean = useRef("");
  const busy = useRef(false);
  const [waits, setWaits] = useState(false);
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
  useKeep(options.id, options.now, options.base);

  const differs = () => !!form.current && serialize(form.current) !== clean.current;

  const save = useCallback((): Promise<boolean> => {
    const { id } = latest.current;
    const before = running.get(id);
    if (before) return before.done;
    const mine: Save = { done: Promise.resolve(false), now: {}, clean: "" };
    const run = async () => {
      busy.current = true;
      setState("saving");
      const answer = answerOf(() => latest.current.save());
      // Not before: "save" can still put a waiting text in its place.
      mine.clean = form.current ? serialize(form.current) : "";
      mine.now = latest.current.now;
      const result = await answer;
      running.delete(id);
      busy.current = false;
      if (result.ok) {
        // What he typed while it saved stays unsaved.
        clean.current = mine.clean;
        const newer = differs();
        setState(newer ? "dirty" : "saved");
        // The form can be gone by now, and then useKeep does not do it.
        if (!newer) forget(id);
        return true;
      }
      mine.failure = result;
      setFailure(result);
      setState("failed");
      if (!form.current?.isConnected && !mine.here)
        toastFailure(
          `We couldn't save ${latest.current.what}. Open it again to find your changes.`,
        );
      else if (result.kind === "signed-out") await askSignedOut();
      return false;
    };
    running.set(id, mine);
    mine.done = run();
    return mine.done;
  }, []);

  const attach = useCallback(
    (element: HTMLFormElement | null) => {
      form.current = element;
      if (!element) return;
      // Some browsers put old text back into the fields, and React does not know it.
      element.reset();
      clean.current = serialize(element);
      const { id, base, restore } = latest.current;
      const typed = kept(id, base);
      if (typed) {
        restore(typed);
        setState("dirty");
      }
      let gone = false;
      const before = running.get(id);
      if (before) {
        before.here = true;
        busy.current = true;
        setWaits(true);
        setState("saving");
        void before.done.then((worked) => {
          if (gone) return;
          busy.current = false;
          setWaits(false);
          if (!worked) {
            setFailure(before.failure ?? null);
            return setState("failed");
          }
          clean.current = before.clean;
          latest.current.moved(before.now as T);
          setState(differs() ? "dirty" : "saved");
        });
      }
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
        gone = true;
        if (before) before.here = false;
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
        await running.get(latest.current.id)?.done;
        return !form.current?.isConnected || !differs();
      },
      lose: () => forget(latest.current.id),
    };
    guard = mine;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    // In the capture phase, so that next/link does not move first.
    // The back button leaves without the question, because the App Router has no event that can
    // stop it. The text comes back with the form (useKeep).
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
    ready: ready && !waits,
    dirty,
    state,
    failure,
    what: options.what,
    save,
    discard,
  };
}

export type DirtyForm = Omit<ReturnType<typeof useDirtyForm>, "attach" | "ready">;
