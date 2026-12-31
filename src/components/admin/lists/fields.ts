import type { ReactNode } from "react";

/** What stands in the dialog: text as it was typed, or a switch. */
export type Values = Record<string, string | boolean>;
/** What goes to the server action. An empty optional field is null. */
export type Input = Record<string, string | number | boolean | string[] | null>;

export type Field = { name: string; label: string; hint?: string } & (
  | {
      type: "text";
      /** The message when it is empty. Without it the field is optional. */
      need?: string;
      placeholder?: string;
      max?: number;
      /** Suggestions. Another text is fine too. */
      list?: string[];
    }
  /** "need" also answers an address that is not a full link. "mail" allows mailto links. */
  | { type: "url"; need: string; placeholder?: string; mail?: boolean }
  /** With "lines" the column holds a list, one entry per line. */
  | { type: "area"; need?: string; rows: number; lines?: boolean }
  | { type: "select"; options: [value: string, label: string][] }
  | { type: "check"; on?: boolean }
  /** The first drawing also stands for "none", as on the site. */
  | { type: "draw"; drawings: [value: string, label: string][]; draw(value: string): ReactNode }
  | { type: "icon"; need: string; show(values: Values): ReactNode }
);

export function valuesOf(fields: Field[], row: object | undefined, order: number): Values {
  const saved = (row ?? {}) as Record<string, unknown>;
  const values: Values = { order: String(order) };
  for (const f of fields) {
    const value = saved[f.name];
    if (f.type === "check") values[f.name] = row ? Boolean(value) : Boolean(f.on);
    else values[f.name] = Array.isArray(value) ? value.join("\n") : String(value ?? "");
  }
  return values;
}

export function inputOf(fields: Field[], values: Values): Input {
  const input: Input = { order: Number(values.order) };
  for (const f of fields) {
    const value = values[f.name]!;
    if (typeof value === "boolean") input[f.name] = value;
    else if (f.type === "area" && f.lines)
      input[f.name] = value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    else input[f.name] = value.trim() || null;
  }
  return input;
}

function isLink(text: string, mail?: boolean): boolean {
  const protocol = URL.parse(text)?.protocol;
  return /^https?:$/.test(protocol ?? "") || (!!mail && protocol === "mailto:");
}

/** The fields that need another value, with the message for each. */
export function errorsOf(fields: Field[], values: Values): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const text = String(values[f.name]).trim();
    if ("need" in f && f.need && !text) errors[f.name] = f.need;
    else if (f.type === "url" && !isLink(text, f.mail)) errors[f.name] = f.need;
    else if (f.type === "text" && f.max && text.length > f.max) {
      const over = text.length - f.max;
      errors[f.name] = `Shorten it by ${over} ${over === 1 ? "character" : "characters"}.`;
    }
  }
  if (!/^\d{1,6}$/.test(String(values.order).trim()))
    errors.order = "Enter a whole number from 0 to 999999.";
  return errors;
}
