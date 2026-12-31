"use client";

import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, GripVertical } from "lucide-react";
import type { useReorder } from "../useReorder";

/**
 * The tools of a card: the grip, and beside it "children" (edit, delete). A lifted card shows
 * only how to move it.
 */
export function Hand({
  order,
  id,
  children,
}: {
  order: Pick<ReturnType<typeof useReorder>, "lifted" | "move" | "handProps">;
  id: number | string;
  children?: ReactNode;
}) {
  const lifted = order.lifted === id;
  const grip = order.handProps(id);
  const name = grip["aria-label"].replace(/^Move |^Put | here$/g, "");
  return (
    <div className="hand">
      <button {...grip} className="grip">
        {lifted ? <Check className="i" aria-hidden /> : <GripVertical className="i" aria-hidden />}
      </button>
      {lifted ? (
        <span className="mover">
          <button
            type="button"
            className="ibtn wet"
            aria-label={`Move ${name} forward`}
            onClick={() => order.move(-1)}
          >
            <ArrowLeft className="i" aria-hidden />
          </button>
          <button
            type="button"
            className="ibtn wet"
            aria-label={`Move ${name} back`}
            onClick={() => order.move(1)}
          >
            <ArrowRight className="i" aria-hidden />
          </button>
        </span>
      ) : (
        children
      )}
    </div>
  );
}
