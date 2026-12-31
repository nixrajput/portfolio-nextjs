import { ZodError, type z } from "zod";
import {
  GoneError,
  InvalidError,
  MESSAGES,
  SignedOutError,
  type ActionResult,
} from "@/lib/admin-error";

const NAMES: Record<string, string> = { iconPath: "icon", customBlurb: "blurb" };

const words = (field: PropertyKey) =>
  NAMES[String(field)] ?? String(field).replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);

/** Parses the input. A rule without its own message answers in plain words, not in those of zod. */
export function read<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  return schema.parse(input, {
    error: (issue) =>
      issue.path?.length ? `Check the ${words(issue.path[0]!)}.` : MESSAGES.invalid,
  });
}

/** Parses only what the input has. The schema alone also fills in defaults for missing fields. */
export function readChanges<T extends z.ZodObject>(
  schema: T,
  input: Partial<z.output<T>>,
): Partial<z.output<T>> {
  const all = Object.entries(read(schema.partial(), input));
  return Object.fromEntries(
    all.filter(([key]) => input[key as keyof typeof input] !== undefined),
  ) as Partial<z.output<T>>;
}

const isTaken = (error: unknown) =>
  (error as { cause?: { code?: string; table_name?: string } })?.cause?.code === "23505" &&
  (error as { cause: { table_name?: string } }).cause.table_name === "projects";

function failure(error: unknown): ActionResult {
  const no = (kind: "signed-out" | "gone" | "invalid" | "server", message: string) =>
    ({ ok: false, kind, message }) as const;
  if (error instanceof SignedOutError) return no("signed-out", MESSAGES["signed-out"]);
  if (error instanceof GoneError) return no("gone", error.message);
  if (error instanceof InvalidError) return no("invalid", error.message);
  if (error instanceof ZodError) return no("invalid", error.issues[0]!.message);
  if (isTaken(error)) return no("invalid", "A project with this repository already exists.");
  console.error("Admin action failed:", error);
  return no("server", MESSAGES.server);
}

/** The body of an admin action. What "work" returns is the undo token of a delete. */
export async function attempt(work: () => Promise<string | void>): Promise<ActionResult> {
  try {
    const undo = await work();
    return undo ? { ok: true, undo } : { ok: true };
  } catch (error) {
    return failure(error);
  }
}
