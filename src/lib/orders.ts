import { eq } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db/client";

/** Takes the rows that a write returned. None means that the record was deleted in the meantime. */
export function mustExist(rows: unknown[]): void {
  if (!rows.length) throw new Error("This entry no longer exists.");
}

/** Writes all places or none: one unknown id takes everything back. */
export async function saveOrder(
  table: PgTable & { id: AnyPgColumn; order: AnyPgColumn },
  items: { id: number | string; order: number }[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const written = await Promise.all(
      items.map(({ id, order }) =>
        tx.update(table).set({ order }).where(eq(table.id, id)).returning({ id: table.id }),
      ),
    );
    written.forEach(mustExist);
  });
}
