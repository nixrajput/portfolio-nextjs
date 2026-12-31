"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";
import { SiteFrame } from "@/components/real/SiteFrame";
import type { ActionResult } from "@/lib/admin-error";
import type { PreviewDraft } from "@/lib/preview";
import { ask } from "../kit/Ask";
import { EmptyState } from "../kit/EmptyState";
import { Hand } from "../kit/Hand";
import { Note } from "../kit/Note";
import { forget, kept } from "../kept";
import { onlyChanged } from "../serialize";
import { useDelete } from "../useDelete";
import { useReorder } from "../useReorder";
import { inputOf, valuesOf, type Field, type Input, type Values } from "./fields";
import { RecordDialog } from "./RecordDialog";
import "@/styles/admin-lists.css";

type Row = { id: number | string; order: number };

export type Tools<T extends Row> = {
  /** The grip, "Edit" and "Delete" of the card. */
  hand: ReactNode;
  edit(): void;
  order: ReturnType<typeof useReorder<T>>;
  /** The place of the card in its group. */
  k: number;
};

export type ListPageProps<T extends Row> = {
  title: string;
  text: string;
  icon: LucideIcon;
  /** Like "question": for "Add question", "Edit question" and the messages. */
  one: string;
  /** What the line over the heading counts: one, many. */
  counted: [string, string];
  /** The section of the site is hidden. Undefined: the list has no section of its own. */
  hidden?: boolean;
  rows: T[];
  /** The column that names a record in labels and messages. */
  name: keyof T & string;
  /** The classes of the <ul> and of each <li>. */
  list: string;
  item?: string;
  /** What stands in the <li>. It has to show "hand", or open "edit" itself. */
  card(row: T, tools: Tools<T>): ReactNode;
  /** Groups stand in the trays of the site. A card moves only inside its group. */
  groupBy?(row: T): string;
  /** A last <li> in each list. "add" opens the dialog with these values. */
  last?(add: (start?: Values) => void, group: string): ReactNode;
  fields: Field[];
  /** Stands over the fields of the dialog and shows what is typed. */
  top?(values: Values): ReactNode;
  /** The real home page beside the list. "draft" holds saved values only. */
  site?: { text: string; draft: PreviewDraft };
  actions: {
    create(input: Input): Promise<ActionResult>;
    update(id: T["id"], input: Partial<Input>): Promise<ActionResult>;
    remove(id: T["id"]): Promise<ActionResult>;
    reorder(input: { items: { id: T["id"]; order: number }[] }): Promise<ActionResult>;
  };
};

function Group<T extends Row>({
  page,
  rows,
  group,
  going,
  edit,
  add,
  drop,
}: {
  page: ListPageProps<T>;
  rows: T[];
  group: string;
  going: T["id"] | null;
  edit(row: T): void;
  add(start?: Values): void;
  drop(row: T): void;
}) {
  const order = useReorder(rows, (moved) =>
    page.actions.reorder({ items: moved.map(({ id, order }) => ({ id, order })) }),
  );
  return (
    <ul className={page.list}>
      {order.rows.map((row, k) => {
        const name = String(row[page.name]);
        const hand = (
          <Hand order={order} id={row.id}>
            <span className="ends">
              <button
                type="button"
                className="ibtn wet"
                aria-label={`Edit ${name}`}
                data-edit
                onClick={() => edit(row)}
              >
                <Pencil className="i" aria-hidden />
              </button>
              <button
                type="button"
                className="ibtn wet red"
                aria-label={`Delete ${name}`}
                onClick={() => drop(row)}
              >
                <Trash2 className="i" aria-hidden />
              </button>
            </span>
          </Hand>
        );
        const leaves = going === row.id;
        return (
          <li
            key={row.id}
            {...order.itemProps(row.id)}
            className={page.item}
            inert={leaves}
            aria-busy={leaves || undefined}
          >
            {page.card(row, { hand, edit: () => edit(row), order, k })}
          </li>
        );
      })}
      {page.last?.(add, group)}
    </ul>
  );
}

/**
 * A list of the admin panel: the cards of the site, one dialog to add and change, a delete with
 * "Undo", and the order by hand. The props hold functions, so only a client component can use it.
 */
export function ListPage<T extends Row>(page: ListPageProps<T>) {
  const { title, text, one, counted, hidden, rows, fields, site, actions } = page;
  const [open, setOpen] = useState<{ row?: T; start?: Values } | null>(null);
  const [going, setGoing] = useState<T["id"] | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const changed = useRef<T["id"] | null>(null);
  const remove = useDelete();

  const nameOf = (row?: T) => `${one}:${row?.id ?? "new"}`;
  const close = (row?: T) => {
    forget(nameOf(row));
    setOpen(null);
  };
  // He left an open dialog with the back button, and here he is again.
  useEffect(() => {
    const all = [undefined, ...rows];
    const at = all.findIndex((row) => kept(nameOf(row), {}));
    if (at < 0) return;
    changed.current = all[at]?.id ?? "new";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows it
    setOpen({ row: all[at] });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  // A saved card can stand in another group, and a deleted one is gone: the focus goes with it.
  useEffect(() => {
    if (open || going !== null || changed.current === null) return;
    if (document.activeElement !== document.body) return;
    const card = document.querySelector(`[data-id="${changed.current}"]`);
    // A card that is still there can go with the next rows.
    if (!card) changed.current = null;
    (card?.querySelector<HTMLElement>("[data-edit]") ?? heading.current)?.focus({
      preventScroll: true,
    });
  }, [rows, open, going]);

  async function drop(row: T) {
    const answer = await ask({
      title: `Delete this ${one}?`,
      text: `"${String(row[page.name])}" leaves your site at once. You can undo this for 10 seconds.`,
      acts: [
        { key: "yes", label: "Delete", look: "danger" },
        { key: "no", label: "Keep it", look: "secondary" },
      ],
    });
    if (answer !== "yes") return;
    changed.current = row.id;
    close(row);
    setGoing(row.id);
    await remove(String(row[page.name]), () => actions.remove(row.id));
    setGoing(null);
  }

  const add = (start?: Values) => setOpen({ start });
  const addButton = (
    <button type="button" className="btn primary lit" onClick={() => add()}>
      <Plus className="i" aria-hidden />
      Add {one}
    </button>
  );

  const group = (name: string, part: T[]) => (
    <Group
      page={page}
      rows={part}
      group={name}
      going={going}
      edit={(row) => setOpen({ row })}
      add={add}
      drop={drop}
    />
  );
  const { groupBy } = page;
  const groups = groupBy ? [...new Set(rows.map(groupBy))] : [];
  const list = groupBy ? (
    <div className="bento">
      {groups.map((name) => {
        const part = rows.filter((row) => groupBy(row) === name);
        return (
          <section key={name} className="tray">
            <h3>{name}</h3>
            {group(name, part)}
          </section>
        );
      })}
    </div>
  ) : (
    group("", rows)
  );

  const plain = title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  const row = open?.row;
  return (
    <>
      <p className="label">
        <span>
          <b>{rows.length}</b> {counted[rows.length === 1 ? 0 : 1]}
          {hidden === undefined ? "" : hidden ? ", section hidden" : ", on your site"}
        </span>
        <i />
      </p>
      <header className="top-line">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <p>{text}</p>
        </div>
        {rows.length ? addButton : null}
      </header>
      {hidden && rows.length ? (
        <div className="page-note">
          <Note
            tone="warn"
            text={
              <>
                This section is hidden, so nobody sees it yet.{" "}
                <Link href="/admin/settings">Show it in Settings</Link>
              </>
            }
          />
        </div>
      ) : null}
      {!rows.length ? (
        <EmptyState icon={page.icon} title={`No ${plain} yet`} text={text}>
          {addButton}
        </EmptyState>
      ) : site ? (
        <div className="beside">
          <section>{list}</section>
          <aside aria-labelledby="on-site">
            <h2 id="on-site">On your site</h2>
            <p>{site.text}</p>
            <SiteFrame draft={site.draft} title="This part of your home page" />
          </aside>
        </div>
      ) : (
        <>
          {/* The cards bring the <h3> of the site. */}
          <h2 className="vh">Your {plain}</h2>
          {list}
        </>
      )}
      {open ? (
        <RecordDialog
          id={nameOf(row)}
          one={one}
          fields={fields}
          row={row}
          start={open.start}
          order={row?.order ?? Math.max(-1, ...rows.map((r) => r.order)) + 1}
          top={page.top}
          save={(input) => {
            changed.current = row?.id ?? "new";
            if (!row) return actions.create(input);
            const old = inputOf(fields, valuesOf(fields, row, row.order));
            return actions.update(row.id, onlyChanged(input, old));
          }}
          onDelete={row && (() => void drop(row))}
          onClose={() => close(row)}
        />
      ) : null}
    </>
  );
}

/** A plain row, for a list that has no card on the site. Use it with list "rows2" and item "it". */
export function PlainRow({
  pic,
  title,
  text,
  tag,
  hand,
}: {
  pic?: ReactNode;
  title: string;
  text?: string;
  tag?: ReactNode;
  hand: ReactNode;
}) {
  return (
    <>
      {pic ? <span className="icon-box">{pic}</span> : null}
      <div className="main">
        <div className="line">
          <b>{title}</b>
          {tag}
        </div>
        {text ? <p className="sub">{text}</p> : null}
      </div>
      {hand}
    </>
  );
}
