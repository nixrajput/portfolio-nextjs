"use client";

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { ActionResult } from "@/lib/admin-error";
import { isLive } from "@/lib/look";
import { say } from "./kit/Toasts";
import { useQuick } from "./useQuick";

type Id = number | string;
type Row = { id: Id; order: number };

const NAMES = ["title", "name", "platform", "label", "question", "text", "role"];
const nameOf = (row: Row) => {
  const values = row as unknown as Record<string, unknown>;
  return String(values[NAMES.find((key) => values[key]) ?? "id"]);
};

/** The order numbers of the group, smallest first. Equal ones are pushed apart to hold an order. */
function places(rows: Row[]): number[] {
  const out: number[] = [];
  for (const { order } of [...rows].sort((a, b) => a.order - b.order))
    out.push(Math.max(order, (out[out.length - 1] ?? -Infinity) + 1));
  return out;
}

/**
 * Order by hand. Enter lifts a card, the arrow keys move it, Enter puts it down, Escape puts it
 * back, and the mouse or a finger drags it by its grip. "rows" is one group: its order numbers
 * change places among themselves. "save" gets the whole group with its new numbers.
 */
export function useReorder<T extends Row>(
  rows: T[],
  save: (rows: T[]) => Promise<ActionResult | void>,
) {
  const sorted = [...rows].sort((a, b) => a.order - b.order);
  const from = sorted.map((r) => `${r.id}:${r.order}`).join();
  const [state, setState] = useState<{ from: string; ids: Id[] | null }>({ from, ids: null });
  // New numbers from the server win over the order on the screen.
  if (state.from !== from) setState({ from, ids: null });
  const [lifted, setLifted] = useState<Id | null>(null);
  const quick = useQuick();

  const ids = (state.from === from && state.ids) || sorted.map((r) => r.id);
  const slots = places(rows);
  const arrange = (order: Id[]) =>
    order.map((id, i) => ({ ...sorted.find((r) => r.id === id)!, order: slots[i]! }));
  const shown = state.from === from && state.ids ? arrange(state.ids) : sorted;

  const items = useRef(new Map<Id, HTMLElement>());
  const was = useRef(new Map<Id, DOMRect>());
  const focused = useRef<HTMLElement | null>(null);
  const before = useRef<Id[]>([]);
  const dragged = useRef(false);

  const show = useCallback(
    (order: Id[] | null) => {
      was.current = new Map(
        [...items.current].map(([id, el]) => [id, el.getBoundingClientRect()] as const),
      );
      focused.current = document.activeElement as HTMLElement | null;
      setState((s) => ({ ...s, ids: order }));
    },
    [setState],
  );

  // What stays glides to its new place, and the focus stays where it was.
  useLayoutEffect(() => {
    const focus = focused.current;
    focused.current = null;
    if (focus?.isConnected && document.activeElement !== focus)
      focus.focus({ preventScroll: true });
    const old = was.current;
    was.current = new Map();
    if (!isLive()) return;
    for (const [id, el] of items.current) {
      const a = old.get(id);
      if (!a || !el.animate) continue;
      const b = el.getBoundingClientRect();
      const x = a.left - b.left;
      const y = a.top - b.top;
      if (Math.abs(x) > 1 || Math.abs(y) > 1)
        el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: "none" }], {
          duration: 320,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
    }
  });

  const commit = (start: Id[], end: Id[]) => {
    if (start.join() === end.join()) return show(null);
    void quick({
      apply: () => show(end),
      back: () => show(start),
      save: () => save(arrange(end)),
      undo: () => save(arrange(start)),
      done: "Order saved",
      sorry: "We couldn't save the order",
    });
  };

  const name = (id: Id) => nameOf(sorted.find((r) => r.id === id)!);

  const drop = () => {
    if (lifted === null) return;
    say(`${name(lifted)} is on place ${ids.indexOf(lifted) + 1}.`);
    setLifted(null);
    commit(before.current, ids);
  };

  const lift = (id: Id) => {
    drop();
    before.current = ids;
    setLifted(id);
    say(
      `${name(id)} picked up. Place ${ids.indexOf(id) + 1} of ${ids.length}. ` +
        "Move it with the arrow keys, then press Enter.",
    );
  };

  /** One place forward (-1) or back (1), while a card is lifted. */
  const move = (by: -1 | 1) => {
    if (lifted === null) return;
    const at = ids.indexOf(lifted);
    const to = at + by;
    if (to < 0 || to >= ids.length) return;
    const next = ids.filter((id) => id !== lifted);
    next.splice(to, 0, lifted);
    show(next);
    say(`Place ${to + 1} of ${ids.length}.`);
  };

  const cancel = () => {
    setLifted(null);
    show(before.current);
    say("Back to its old place.");
  };

  const drag = (id: Id) => (down: PointerEvent<HTMLElement>) => {
    if (down.button || lifted !== null) return;
    const row = items.current.get(id);
    if (!row) return;
    const grip = down.currentTarget;
    const boxes = ids.map((i) => items.current.get(i)!.getBoundingClientRect());
    const at = ids.indexOf(id);
    // In one column the others make room. In a grid the place under the pointer is marked.
    const column = boxes.every((b) => Math.abs(b.left - boxes[0]!.left) < 2);
    const { clientX: x0, clientY: y0 } = down;
    const scroll0 = scrollY;
    let to = at;
    let moved = false;
    const onMove = (e: globalThis.PointerEvent) => {
      const dx = e.clientX - x0;
      const dy = e.clientY - y0 + scrollY - scroll0;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      row.dataset.lifted = "true";
      if (column) {
        const mid = boxes[at]!.top + boxes[at]!.height / 2 + dy;
        to = boxes.filter((b, i) => i !== at && b.top + b.height / 2 < mid).length;
        row.style.transform = `translateY(${dy}px)`;
        ids.forEach((i, k) => {
          if (k === at) return;
          const h = boxes[at]!.height;
          const shift = k > at && k <= to ? -h : k < at && k >= to ? h : 0;
          const other = items.current.get(i)!;
          other.style.transition = isLive() ? "transform 0.22s" : "";
          other.style.transform = shift ? `translateY(${shift}px)` : "";
        });
      } else {
        row.style.transform = `translate(${dx}px,${dy}px)`;
        const y = e.clientY + scrollY - scroll0;
        const over = boxes.findIndex(
          (b) => e.clientX > b.left && e.clientX < b.right && y > b.top && y < b.bottom,
        );
        to = over < 0 ? at : over;
        ids.forEach((i, k) =>
          items.current.get(i)!.toggleAttribute("data-land", k === to && k !== at),
        );
      }
      if (e.clientY < 130) scrollBy(0, -9);
      else if (e.clientY > innerHeight - 170) scrollBy(0, 9);
    };
    const end = (e: globalThis.PointerEvent) => {
      grip.removeEventListener("pointermove", onMove);
      grip.removeEventListener("pointerup", end);
      grip.removeEventListener("pointercancel", end);
      if (!moved) return;
      // The click that follows a drag must not lift the card.
      dragged.current = true;
      setTimeout(() => (dragged.current = false), 50);
      delete row.dataset.lifted;
      for (const i of ids) {
        const el = items.current.get(i)!;
        el.style.transform = el.style.transition = "";
        el.removeAttribute("data-land");
      }
      const next = ids.filter((i) => i !== id);
      next.splice(e.type === "pointerup" ? to : at, 0, id);
      commit(ids, next);
    };
    grip.setPointerCapture(down.pointerId);
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  };

  return {
    rows: shown,
    lifted,
    move,
    /** For the grip button of a card. */
    handProps: (id: Id) => ({
      type: "button" as const,
      "aria-pressed": lifted === id,
      "aria-label": lifted === id ? `Put ${name(id)} here` : `Move ${name(id)}`,
      onClick: () => {
        if (!dragged.current) (lifted === id ? drop : () => lift(id))();
      },
      onKeyDown: (e: KeyboardEvent) => {
        if (lifted !== id) return;
        if (e.key.startsWith("Arrow")) {
          e.preventDefault();
          move(e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      },
      onPointerDown: drag(id),
    }),
    /** For the card itself. */
    itemProps: (id: Id) => ({
      "data-id": id,
      "data-lifted": lifted === id || undefined,
      ref: (el: HTMLElement | null) => {
        if (el) items.current.set(id, el);
        return () => void items.current.delete(id);
      },
    }),
  };
}
