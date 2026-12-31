import { eq } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db/client";
import { GoneError } from "@/lib/admin-error";

/** Takes the rows that a write returned. None means that the record was deleted in the meantime. */
export function mustExist(rows: unknown[]): void {
  if (!rows.length) throw new GoneError();
}

/** Writes the given fields of one record. */
export async function saveChanges(
  table: PgTable & { id: AnyPgColumn },
  id: number | string,
  data: object,
  on: Pick<typeof db, "update"> = db,
): Promise<void> {
  // Nothing changed. Drizzle refuses an update without fields.
  if (!Object.keys(data).length) return;
  mustExist(await on.update(table).set(data).where(eq(table.id, id)).returning({ id: table.id }));
}

/** Writes all places or none: one unknown id takes everything back. */
export async function saveOrder(
  table: PgTable & { id: AnyPgColumn; order: AnyPgColumn },
  items: { id: number | string; order: number }[],
): Promise<void> {
  await db.transaction(async (tx) => {
    // One order for all transactions, so two of them never wait for each other.
    const sorted = [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
    const written = await Promise.all(
      sorted.map(({ id, order }) =>
        tx.update(table).set({ order }).where(eq(table.id, id)).returning({ id: table.id }),
      ),
    );
    written.forEach(mustExist);
  });
}
