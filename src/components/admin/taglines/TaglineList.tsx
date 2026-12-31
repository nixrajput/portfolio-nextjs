"use client";

import { useMemo } from "react";
import { CircleCheck, EyeOff, Quote } from "lucide-react";
import { createTagline, deleteTagline, reorderTaglines, updateTagline } from "@/app/admin/actions";
import { TAGLINE_MAX } from "@/lib/limits";
import type { PreviewDraft } from "@/lib/preview";
import { Note } from "../kit/Note";
import type { Field } from "../lists/fields";
import { ListPage, PlainRow } from "../lists/ListPage";
import { SayView } from "./SayView";

const fields: Field[] = [
  {
    name: "text",
    label: "Tagline",
    type: "text",
    need: "Enter a tagline.",
    max: TAGLINE_MAX,
    placeholder: "Rise above limits",
    hint: `Up to ${TAGLINE_MAX} characters. Three to five words look best.`,
  },
  { name: "active", label: "Active", type: "check", on: true },
];

export type TaglineRow = { id: string; text: string; active: boolean; order: number };

export function TaglineList({ rows }: { rows: TaglineRow[] }) {
  const active = rows.filter((row) => row.active);
  const shown = active[0]?.text;
  const site = useMemo(() => {
    const draft: PreviewDraft = {
      visible: { about: true, contact: true },
      tagline: shown,
      at: "drop",
    };
    return { text: "The second section of the home page, full of liquid.", draft };
  }, [shown]);

  return (
    <>
      {rows.length && !shown ? (
        <div className="page-note">
          <Note
            tone="warn"
            text="No tagline is active, so your site leaves the second section out."
          />
        </div>
      ) : null}
      <ListPage
        title="Taglines"
        text="The big words of the second section, and the line in the header. The site shows one of the active taglines and changes it when the page is renewed."
        icon={Quote}
        one="tagline"
        counted={[`tagline, ${active.length} active`, `taglines, ${active.length} active`]}
        rows={rows}
        name="text"
        list="rows2"
        item="it"
        card={(row, { hand }) => (
          <PlainRow
            title={row.text}
            tag={
              row.active ? (
                <span className="tag good">
                  <CircleCheck className="i" aria-hidden />
                  Active
                </span>
              ) : (
                <span className="tag quiet">
                  <EyeOff className="i" aria-hidden />
                  Not active
                </span>
              )
            }
            hand={hand}
          />
        )}
        fields={fields}
        top={(values) => <SayView text={String(values.text)} />}
        site={shown === undefined ? undefined : site}
        actions={{
          create: createTagline,
          update: updateTagline,
          remove: deleteTagline,
          reorder: ({ items }) => reorderTaglines(items.map(({ id }) => id)),
        }}
      />
    </>
  );
}
