"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import { ArrowDown, ArrowUp, ImagePlus, X } from "lucide-react";
import { Field, tied } from "./parts";
import { linkError, PICTURE_TYPES, refusal, send } from "./upload";

const MAX = 6;

/** Why this link can't join the gallery, or undefined. */
export const shotError = (link: string, shots: string[]) =>
  linkError(link) ?? (shots.length < MAX ? undefined : `Only ${MAX} fit. Remove one first.`);

/** The gallery of the quick view, in order. "onChange" gets a step, because uploads end later. */
export function ShotsField({
  shots,
  error,
  link,
  onLink,
  onBusy,
  onError,
  onChange,
}: {
  shots: string[];
  error?: string;
  /** The text that waits in the field for a link. */
  link: string;
  onLink: (link: string) => void;
  onBusy: (busy: boolean) => void;
  onError: (message?: string) => void;
  onChange: (step: (shots: string[]) => string[]) => void;
}) {
  const [busy, setBusy] = useState("");
  const uploading = !!busy;
  useEffect(() => onBusy(uploading), [uploading, onBusy]);
  // An upload that ends after "Discard" changes nothing.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => void (gone.current = true);
  }, []);
  const box = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null);

  const add = (url: string) => onChange((now) => (now.length < MAX ? [...now, url] : now));

  async function take(list: File[]) {
    const room = MAX - shots.length;
    let problem = list.length > room ? `Only ${MAX} fit. The last ones were left out.` : undefined;
    onError();
    // One after the other: each one that arrives stays, also when the next one fails.
    for (const file of list.slice(0, room)) {
      const no = refusal(file, false);
      if (no) {
        problem = no;
        continue;
      }
      setBusy(file.name);
      try {
        const url = await send(file, "projects");
        if (gone.current) return;
        add(url);
      } catch (e) {
        if (gone.current) return;
        problem = (e as Error).message;
        break;
      }
    }
    setBusy("");
    onError(problem);
  }

  function addLink() {
    const no = shotError(link, shots);
    onError(no);
    if (no) return;
    add(link.trim());
    onLink("");
  }

  /** Moves a picture, or takes it away with 0. The focus stays on it, or goes to what is left. */
  function move(at: number, by: -1 | 0 | 1) {
    flushSync(() =>
      onChange((now) => {
        const next = [...now];
        const [shot] = next.splice(at, 1);
        if (by) next.splice(at + by, 0, shot!);
        return next;
      }),
    );
    const rows = box.current!.querySelectorAll("li");
    const row = rows[Math.min(at + by, rows.length - 1)];
    const to =
      row?.querySelector<HTMLElement>(`[data-by="${by}"]:not([disabled])`) ??
      row?.querySelector<HTMLElement>("button:not([disabled])") ??
      box.current!.querySelector<HTMLElement>(".add");
    to?.focus();
  }

  return (
    <Field
      name="screenshots"
      label="Screenshots"
      optional
      group
      error={error}
      hint={`The gallery of the quick view, in this order. ${shots.length} of ${MAX}.`}
    >
      <div ref={box} role="group" aria-labelledby="l-screenshots">
        {shots.length > 0 && (
          <ul className="shots2">
            {shots.map((src, i) => (
              // By place: the same picture can stand here twice.
              <li key={i}>
                <Image src={src} alt="" width={64} height={44} unoptimized />
                <span>{src}</span>
                <button
                  type="button"
                  className="ibtn wet"
                  data-by={-1}
                  disabled={i === 0}
                  aria-label={`Move screenshot ${i + 1} up`}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="i" aria-hidden />
                </button>
                <button
                  type="button"
                  className="ibtn wet"
                  data-by={1}
                  disabled={i === shots.length - 1}
                  aria-label={`Move screenshot ${i + 1} down`}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="i" aria-hidden />
                </button>
                <button
                  type="button"
                  className="ibtn wet red"
                  data-by={0}
                  aria-label={`Remove screenshot ${i + 1}`}
                  onClick={() => move(i, 0)}
                >
                  <X className="i" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {(shots.length < MAX || link) && (
          <div className="or wrap-or">
            <button
              type="button"
              className="btn secondary wet add"
              aria-disabled={!!busy}
              onClick={() => !busy && files.current!.click()}
            >
              <ImagePlus className="i" aria-hidden />
              {busy ? "Uploading" : "Add screenshots"}
            </button>
            <input
              {...tied("screenshots", error)}
              className="in"
              type="url"
              placeholder="Or paste the link of an image"
              aria-label="Link of a screenshot"
              value={link}
              onChange={(e) => onLink(e.target.value)}
              onKeyDown={(e) => {
                // Enter would save the whole form.
                if (e.key !== "Enter") return;
                e.preventDefault();
                addLink();
              }}
            />
            <button type="button" className="btn secondary wet" onClick={addLink}>
              Add
            </button>
          </div>
        )}
        <p className="vh" role="status">
          {busy ? `Uploading ${busy}` : ""}
        </p>
        <input
          ref={files}
          type="file"
          multiple
          hidden
          accept={PICTURE_TYPES}
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            e.target.value = "";
            void take(list);
          }}
        />
      </div>
    </Field>
  );
}
