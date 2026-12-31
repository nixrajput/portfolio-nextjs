"use client";

import { useCallback } from "react";
import { restoreDeleted } from "@/app/admin/actions";
import type { ActionResult } from "@/lib/admin-error";
import { useQuick } from "./useQuick";

/**
 * A delete with "Undo". The server answers with the sealed row, and Undo puts it back with its id,
 * its place and every column.
 */
export function useDelete(): (remove: () => Promise<ActionResult>) => Promise<void> {
  const quick = useQuick();
  return useCallback(
    (remove) => {
      let token = "";
      return quick({
        apply() {},
        back() {},
        async save() {
          const result = await remove();
          if (result.ok) token = result.undo ?? "";
          return result;
        },
        undo: () => restoreDeleted(token),
        done: "Deleted",
        sorry: "We couldn't delete it",
      });
    },
    [quick],
  );
}
