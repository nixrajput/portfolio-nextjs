"use client";

import {
  startTransition,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Trash2, X } from "lucide-react";
import { answerOf, type ActionResult, type Failure } from "@/lib/admin-error";
import { ask, Modal } from "../kit/Ask";
import { Note } from "../kit/Note";
import { toast, toastFailure } from "../kit/Toasts";
import { kept, useKeep } from "../kept";
import { DrawingPicker } from "./DrawingPicker";
import { errorsOf, inputOf, valuesOf, type Field, type Input, type Values } from "./fields";
import { IconField } from "./IconField";

const idOf = (name: string) => `rec-${name}`;

function textOf({ kind, message }: Failure): string {
  if (kind === "offline") return "You are offline. Your changes are still here.";
  if (kind === "signed-out") return "You are signed out. Your changes are still here.";
  if (kind === "server") return "Your changes are still here. Try again.";
  return kind === "gone" ? `${message} Your text is still here.` : message;
}

/**
 * The saves that run, by record. He can leave with the back button and open the same record again.
 * The new dialog then waits for the save, so nothing is sent twice. "here": it is open now.
 */
type Save = { result: Promise<{ ok: true } | Failure>; here?: boolean };
const running = new Map<string, Save>();

function waitFor(save: Save, end: (result: { ok: true } | Failure) => void) {
  let gone = false;
  save.here = true;
  void save.result.then((result) => {
    if (!gone) end(result);
  });
  return () => {
    gone = true;
    save.here = false;
  };
}

/** The dialog of every list: add a record, or change "row". It closes only when it is saved. */
export function RecordDialog({
  id: record,
  one,
  fields,
  row,
  start,
  order,
  top,
  save,
  onDelete,
  onClose,
}: {
  /** Names the record. Its unsaved text is kept under this name. */
  id: string;
  /** Like "question". */
  one: string;
  fields: Field[];
  row?: object;
  /** Values that a new record starts with. */
  start?: Values;
  order: number;
  /** Stands over the fields and shows what is typed. */
  top?(values: Values): ReactNode;
  save(input: Input): Promise<ActionResult>;
  onDelete?(): void;
  onClose(): void;
}) {
  const [plain] = useState<Values>(() => valuesOf(fields, row, order));
  const [first] = useState<Values>(() => ({ ...plain, ...start }));
  // What he typed before he left with the back button.
  const [back] = useState(() => kept(record, first) as Values | null);
  const [values, setValues] = useState<Values>({ ...first, ...back });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [before] = useState(() => running.get(record));
  const [saving, setSaving] = useState(!!before);
  const [uploading, setUploading] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  const typed = Object.keys(first).some((key) => first[key] !== values[key]);
  useKeep(record, typed ? values : plain, plain);
  const dirty = uploading || typed;
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stop);
    return () => removeEventListener("beforeunload", stop);
  }, [dirty]);

  function fail(result: Failure) {
    setFailure(result);
    button.current?.focus();
    // The list behind takes its row away.
    if (result.kind === "gone") router.refresh();
  }

  useEffect(() => {
    if (!before) return;
    return waitFor(before, (result) => {
      // The list behind can still show the old row. The dialog closes together with the new ones.
      if (result.ok)
        return startTransition(() => {
          router.refresh();
          onClose();
        });
      setSaving(false);
      fail(result);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the save of the dialog before
  }, [before]);

  const tell = (name: string, message: string) => setErrors((e) => ({ ...e, [name]: message }));
  const set = (name: string, value: string | boolean) => {
    setValues((v) => ({ ...v, [name]: value }));
    tell(name, "");
  };

  async function close() {
    if (saving) return;
    if (dirty) {
      const answer = await ask({
        title: "Discard your changes?",
        text: "They are not saved yet.",
        acts: [
          { key: "yes", label: "Discard changes", look: "danger" },
          { key: "no", label: "Keep editing", look: "secondary" },
        ],
      });
      if (answer !== "yes") return;
    }
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const found = errorsOf(fields, values);
    if (uploading)
      for (const f of fields)
        if (f.type === "icon")
          found[f.name] = "The icon is still uploading. Save again in a moment.";
    setErrors(found);
    const bad = [...fields.map((f) => f.name), "order"].find((name) => found[name]);
    if (bad) return document.getElementById(idOf(bad))?.focus();
    setSaving(true);
    setFailure(null);
    const mine: Save = { result: answerOf(() => save(inputOf(fields, values))) };
    running.set(record, mine);
    const result = await mine.result;
    running.delete(record);
    setSaving(false);
    if (result.ok) {
      toast(row ? "Changes saved" : `${one[0]!.toUpperCase()}${one.slice(1)} added`);
      return onClose();
    }
    if (button.current) return fail(result);
    if (!mine.here)
      toastFailure(`We couldn't save this ${one}. Open the page again to find your changes.`);
  }

  const firstInput = fields.find((f) => f.type !== "check")?.name;

  function control(f: Field) {
    const id = idOf(f.name);
    const value = String(values[f.name]);
    const props = {
      id,
      name: f.name,
      className: "in",
      "aria-invalid": errors[f.name] ? true : undefined,
      "aria-describedby": `${id}-h ${id}-e`,
      "data-first": !row && f.name === firstInput ? true : undefined,
    };
    switch (f.type) {
      case "area":
        return (
          <textarea
            {...props}
            rows={f.rows}
            value={value}
            onChange={(e) => set(f.name, e.target.value)}
          />
        );
      case "select":
        return (
          <select {...props} value={value} onChange={(e) => set(f.name, e.target.value)}>
            {f.options.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        );
      case "draw":
        return (
          <DrawingPicker
            label={`${id}-l`}
            drawings={f.drawings}
            value={value}
            draw={f.draw}
            onChange={(key) => set(f.name, key)}
          />
        );
      case "icon":
        return (
          <IconField
            id={id}
            label={`${id}-l`}
            value={value}
            onChange={(url) => set(f.name, url)}
            onBusy={setUploading}
            onError={(message) => tell(f.name, message)}
          >
            {f.show(values)}
          </IconField>
        );
      case "check":
        return null;
      default:
        return (
          <>
            <input
              {...props}
              type={f.type}
              autoComplete="off"
              placeholder={f.placeholder}
              list={"list" in f && f.list ? `${id}-o` : undefined}
              value={value}
              onChange={(e) => set(f.name, e.target.value)}
            />
            {"list" in f && f.list ? (
              <datalist id={`${id}-o`}>
                {f.list.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            ) : null}
          </>
        );
    }
  }

  const under = (name: string, hint?: string) => (
    <>
      {hint ? (
        <p className="hint" id={`${idOf(name)}-h`}>
          {hint}
        </p>
      ) : null}
      {errors[name] ? (
        <p className="err" id={`${idOf(name)}-e`} role="alert">
          <CircleAlert className="i" aria-hidden />
          {errors[name]}
        </p>
      ) : null}
    </>
  );

  const title = `${row ? "Edit" : "Add"} ${one}`;
  return (
    <Modal onCancel={() => void close()} aria-labelledby="record-heading">
      <form className="win rec" noValidate onSubmit={submit}>
        <header>
          <h2 id="record-heading" tabIndex={-1} data-first={row ? true : undefined}>
            {title}
          </h2>
          <button type="button" className="x wet" aria-label="Close" onClick={() => void close()}>
            <X className="i" aria-hidden />
          </button>
        </header>
        {/* What is typed while it saves would be lost when the dialog closes. */}
        <div className="mid" inert={saving}>
          {top?.(values)}
          {fields.map((f) => {
            const id = idOf(f.name);
            if (f.type === "check")
              return (
                <div key={f.name} className="field">
                  <button
                    id={id}
                    type="button"
                    className="sw"
                    role="switch"
                    aria-checked={values[f.name] === true}
                    onClick={() => set(f.name, !values[f.name])}
                  >
                    <i className="knob">
                      <i />
                    </i>
                    <span>{f.label}</span>
                  </button>
                  {under(f.name, f.hint)}
                </div>
              );
            const group = f.type === "draw" || f.type === "icon";
            const optional = (f.type === "text" || f.type === "area") && !f.need;
            return (
              <div key={f.name} className={errors[f.name] ? "field bad" : "field"}>
                <div className="name-row">
                  {group ? (
                    <span id={`${id}-l`}>{f.label}</span>
                  ) : (
                    <label htmlFor={id}>{f.label}</label>
                  )}
                  {optional ? <em>Optional</em> : null}
                </div>
                {control(f)}
                {under(f.name, f.hint)}
              </div>
            );
          })}
          <div className={errors.order ? "field bad" : "field"}>
            <div className="name-row">
              <label htmlFor="rec-order">Order</label>
            </div>
            <input
              id="rec-order"
              name="order"
              className="in"
              inputMode="numeric"
              autoComplete="off"
              aria-invalid={errors.order ? true : undefined}
              aria-describedby="rec-order-h rec-order-e"
              value={String(values.order)}
              onChange={(e) => set("order", e.target.value)}
            />
            {under("order", "Lower comes first. You can also drag it in the list.")}
          </div>
        </div>
        {failure ? (
          <div className="form-note">
            <Note
              title={`We couldn't save this ${one}`}
              text={textOf(failure)}
              action={
                failure.kind === "signed-out" ? (
                  // A new tab, so that what was typed stays here.
                  <a className="btn secondary wet" href="/login" target="_blank" rel="noopener">
                    Login with GitHub
                  </a>
                ) : null
              }
            />
          </div>
        ) : back ? (
          <div className="form-note">
            <Note tone="info" text="Your unsaved changes are back." />
          </div>
        ) : null}
        <footer>
          {onDelete ? (
            <button
              type="button"
              className="link wet"
              onClick={() => {
                if (!saving) onDelete();
              }}
            >
              <Trash2 className="i" aria-hidden />
              Delete
            </button>
          ) : null}
          <button type="button" className="btn secondary wet" onClick={() => void close()}>
            Cancel
          </button>
          <button ref={button} type="submit" className="btn primary lit" aria-busy={saving}>
            {saving ? "Saving" : row ? "Save changes" : title}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
