"use client";

import { useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/admin-error";
import {
  approveTestimonial,
  deleteTestimonial,
  rejectTestimonial,
  toggleFeatured,
  waitTestimonial,
} from "@/lib/testimonials/actions";
import type { Word } from "@/lib/testimonials/words";
import { ask } from "../kit/Ask";
import { useDelete } from "../useDelete";
import { useQuick } from "../useQuick";

const SAVE = {
  pending: waitTestimonial,
  approved: approveTestimonial,
  rejected: rejectTestimonial,
};

type Values = Partial<Pick<Word, "status" | "featured">> & { leaving?: boolean };
/** "open": the server has not answered yet. */
type Change = { values: Values; open: boolean };

export type ShownWord = Word & { leaving?: boolean };

/** The card with the button goes away, and the focus must not get lost with it. */
const toHeading = () => document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });

/** The testimonials with every decision at once on the screen. "from" comes from the server. */
export function useWords(from: Word[]) {
  const quick = useQuick();
  const remove = useDelete();
  const [state, setState] = useState<{ from: Word[]; changes: Record<string, Change> }>({
    from,
    changes: {},
  });
  // New rows from the server win, except over a decision that is still on its way.
  if (state.from !== from)
    setState({
      from,
      changes: Object.fromEntries(Object.entries(state.changes).filter(([, c]) => c.open)),
    });

  const leaver = useRef<string | null>(null);
  useEffect(() => {
    if (!leaver.current || from.some((word) => word.id === leaver.current)) return;
    leaver.current = null;
    toHeading();
  }, [from]);

  const put = (id: string, values: Values, open: boolean) =>
    setState((s) => ({ ...s, changes: { ...s.changes, [id]: { values, open } } }));

  const change = (
    { id, status, featured }: Word,
    values: Values,
    save: () => Promise<ActionResult>,
    undo: () => Promise<ActionResult>,
    done: string,
  ) =>
    void quick({
      apply: () => put(id, values, true),
      back: () => put(id, { status, featured }, false),
      async save() {
        const result = await save();
        put(id, values, false);
        return result;
      },
      undo,
      done,
      sorry: "We couldn't save your decision",
    });

  const decide = (word: Word, status: "approved" | "rejected", done: string) => {
    change(
      word,
      { status },
      () => SAVE[status](word.id),
      () => SAVE[word.status](word.id),
      done,
    );
    toHeading();
  };

  return {
    words: from
      .map((word): ShownWord => ({ ...word, ...state.changes[word.id]?.values }))
      .sort((a, b) => Number(b.featured) - Number(a.featured)),
    acts: {
      approve: (word: Word) => decide(word, "approved", "Published"),
      reject: (word: Word) =>
        decide(word, "rejected", word.status === "approved" ? "Taken off your site" : "Rejected"),
      first: (word: Word) =>
        change(
          word,
          { featured: !word.featured },
          () => toggleFeatured(word.id, !word.featured),
          () => toggleFeatured(word.id, word.featured),
          word.featured ? "No longer shown first" : "Shown first",
        ),
      async remove({ id, voice }: Word) {
        const answer = await ask({
          title: "Delete this testimonial?",
          text: `This removes the words of ${voice.name}. To only keep them off your site, reject them.`,
          acts: [
            { key: "yes", label: "Delete", look: "danger" },
            { key: "no", label: "Keep it", look: "secondary" },
          ],
        });
        if (answer !== "yes") return;
        leaver.current = id;
        await remove(voice.name, async () => {
          put(id, { leaving: true }, true);
          let ok = false;
          try {
            const result = await deleteTestimonial(id);
            ok = result.ok;
            return result;
          } finally {
            put(id, ok ? { leaving: true } : {}, false);
          }
        });
      },
    },
  };
}

export type WordActs = ReturnType<typeof useWords>["acts"];
