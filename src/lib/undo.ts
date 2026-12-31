import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, getTableColumns } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db/client";
import {
  experiences,
  faqs,
  fundingLinks,
  projects,
  services,
  skills,
  socialLinks,
  taglines,
  testimonials,
} from "@/db/schema";
import { InvalidError } from "@/lib/admin-error";
import { mustExist } from "@/lib/orders";

const TABLES = {
  experiences,
  faqs,
  fundingLinks,
  projects,
  services,
  skills,
  socialLinks,
  taglines,
  testimonials,
};
export type TableName = keyof typeof TABLES;

const tableOf = (name: TableName) => TABLES[name] as unknown as PgTable & { id: AnyPgColumn };

// The signature keeps restore to rows that takeOut removed: projects.artSvg goes inline into the
// public page, so no text from a browser may reach it without cleanSvg.
function sign(body: string): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", `undo:${secret}`).update(body).digest();
}

/** Deletes one row and answers with the whole row, sealed. */
export async function takeOut(name: TableName, id: number | string): Promise<string> {
  const table = tableOf(name);
  const rows = await db.delete(table).where(eq(table.id, id)).returning();
  mustExist(rows);
  const body = Buffer.from(JSON.stringify([name, rows[0]])).toString("base64url");
  return `${body}.${sign(body).toString("base64url")}`;
}

/** Puts a removed row back with its id, its place and every column. */
export async function putBack(token: string): Promise<void> {
  const [body = "", mark = ""] = token.split(".");
  const given = Buffer.from(mark, "base64url");
  const wanted = sign(body);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
    throw new InvalidError("This can't be undone anymore.");
  const [name, row] = JSON.parse(Buffer.from(body, "base64url").toString()) as [
    TableName,
    Record<string, unknown>,
  ];
  const columns = getTableColumns(TABLES[name]) as Record<string, { dataType: string }>;
  for (const [key, value] of Object.entries(row))
    if (columns[key]?.dataType === "date" && value) row[key] = new Date(value as string);
  // The site has one main link, and another one may have become it since.
  if (name === "fundingLinks" && row.primary) {
    const main = db.select({ id: fundingLinks.id }).from(fundingLinks);
    row.primary = !(await main.where(eq(fundingLinks.primary, true)).limit(1)).length;
  }
  if (row.artSvg) {
    const { cleanSvg, SvgError } = await import("@/lib/art/clean");
    try {
      row.artSvg = cleanSvg(row.artSvg as string);
    } catch (error) {
      if (!(error instanceof SvgError)) throw error;
      // The project comes back without a drawing, which is better than not at all.
      row.artSvg = null;
    }
  }
  await db.insert(tableOf(name)).values(row as never);
}
