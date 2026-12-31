"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { answerOf, MESSAGES, type ActionResult, type Failure } from "@/lib/admin-error";
import { askSignedOut } from "./kit/Ask";
import { pageNote } from "./kit/Note";
import { toast } from "./kit/Toasts";

export type Change = {
  /** Shows the change at once. */
  apply(): void;
  /** Takes it back, when the server refuses. */
  back(): void;
  save(): Promise<ActionResult | void>;
  undo?(): Promise<ActionResult | void>;
  /** The toast after it worked. Empty: no toast. */
  done: string;
  /** What the toast is about, if it has to stay beside later ones (see toast). */
  about?: string;
  /** The title of the note after it failed, like "We couldn't save the order". */
  sorry: string;
};

function textOf({ kind, message }: Failure): string {
  if (kind === "server") return "Everything is as it was before.";
  if (kind === "signed-out") return "You are signed out. Log in, then try again.";
  return kind === "invalid" ? message : MESSAGES[kind];
}

/** A change that shows at once. If the server refuses, it goes back and says so. */
export function useQuick(): (change: Change) => Promise<void> {
  const router = useRouter();
  return useCallback(
    async function quick(change: Change) {
      pageNote(null);
      change.apply();
      const result = await answerOf(change.save);
      if (result.ok) {
        const { apply, back, undo, sorry, about } = change;
        if (change.done)
          toast(
            change.done,
            undo && (() => quick({ apply: back, back: apply, save: undo, done: "", sorry })),
            about,
          );
        return;
      }
      change.back();
      if (result.kind === "signed-out") await askSignedOut();
      // The record is gone, so the list takes its row away.
      if (result.kind === "gone") router.refresh();
      pageNote({
        title: change.sorry,
        text: textOf(result),
        again: result.kind === "gone" ? undefined : () => void quick(change),
      });
    },
    [router],
  );
}
