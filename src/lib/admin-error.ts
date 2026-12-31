/** What went wrong with an admin change. The server answers with a value, because Next.js hides
 *  the text of a thrown action error in production. */
export type ErrorKind = "signed-out" | "offline" | "gone" | "invalid" | "server";

export type Failure = { ok: false; kind: ErrorKind; message: string };

/** The answer of every admin action. "undo" comes with a delete, for restoreDeleted. */
export type ActionResult =
  { ok: true; undo?: string } | { ok: false; kind: Exclude<ErrorKind, "offline">; message: string };

export const MESSAGES = {
  "signed-out": "You are signed out. Log in again to go on.",
  offline: "You are offline. Connect again, then try once more.",
  gone: "This entry no longer exists.",
  invalid: "Check what you entered.",
  server: "Something went wrong. Try again.",
} satisfies Record<ErrorKind, string>;

export class SignedOutError extends Error {}
export class InvalidError extends Error {}
export class GoneError extends Error {
  constructor() {
    super(MESSAGES.gone);
  }
}

export function errorKind(result: unknown): ErrorKind {
  const failed = result as Partial<Failure> | null | undefined;
  if (failed?.ok === false && failed.kind) return failed.kind;
  // A request that got no answer: fetch throws a TypeError.
  if (result instanceof TypeError || globalThis.navigator?.onLine === false) return "offline";
  return "server";
}

/** Runs a save from the browser. A request that throws becomes a failure too. */
export async function answerOf(
  save: () => Promise<ActionResult | void>,
): Promise<{ ok: true; undo?: string } | Failure> {
  try {
    return (await save()) ?? { ok: true };
  } catch (error) {
    const kind = errorKind(error);
    return { ok: false, kind, message: MESSAGES[kind] };
  }
}
