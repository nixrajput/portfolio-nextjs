"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode, type SyntheticEvent } from "react";
import { CircleAlert } from "lucide-react";
import { pill } from "@/lib/liquid/pill";
import { isLive, onMotion } from "@/lib/look";

/** The pictures below live under the mouse and with the focus. "data-alive" is the box that counts. */
const wake = (on: boolean) => (event: SyntheticEvent<HTMLElement>) => {
  const box = (event.target as Element).closest("[data-alive]");
  if (!box) return;
  const next = (event.nativeEvent as FocusEvent).relatedTarget as Node | null;
  if (on && isLive()) box.querySelector(".art")?.classList.add("play");
  if (!on && !box.contains(next)) box.querySelector(".art")?.classList.remove("play");
};
export const alive = {
  onPointerOver: wake(true),
  onPointerOut: wake(false),
  onFocus: wake(true),
  onBlur: wake(false),
};

/** One of a few choices, marked by the liquid. */
export function Segment<K extends string>({
  options,
  chosen,
  onChoose,
  className = "seg",
  ...props
}: {
  options: readonly (readonly [key: K, label: string, count?: number])[];
  chosen: K;
  onChoose: (key: K) => void;
} & Pick<ComponentProps<"div">, "id" | "className" | "aria-label" | "aria-labelledby">) {
  const box = useRef<HTMLDivElement>(null);
  const liquid = useRef<ReturnType<typeof pill>>(undefined);

  // The pill holds a copy of the options, so new counts need a new one.
  const words = options.join();
  useEffect(() => {
    const el = box.current!;
    const made = pill(el, () => el.querySelector(":scope > .opt[aria-pressed=true]"), {
      pull: 1.4,
      dive: true,
    });
    liquid.current = made;
    made.go(true);
    const off = onMotion(() => made.go(true));
    return () => {
      off();
      made.off();
    };
  }, [words]);
  useEffect(() => liquid.current?.go(), [chosen]);

  return (
    <div {...props} ref={box} className={`choices ${className}`} role="group">
      {options.map(([key, label, count]) => (
        <button
          key={key}
          type="button"
          className="opt"
          aria-pressed={key === chosen}
          onClick={() => onChoose(key)}
        >
          {label}
          {count === undefined ? null : <small>{count}</small>}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  on,
  children,
  ...props
}: { on: boolean; children: ReactNode } & ComponentProps<"button">) {
  return (
    <button {...props} type="button" className="sw" role="switch" aria-checked={on}>
      <i className="knob">
        <i />
      </i>
      <span>{children}</span>
    </button>
  );
}

/** The attributes that tie a control to its label, its hint and its error. */
export const tied = (name: string, error?: string, hint = true) => ({
  id: `f-${name}`,
  "aria-invalid": error ? true : undefined,
  "aria-describedby":
    [hint && `h-${name}`, error && `e-${name}`].filter(Boolean).join(" ") || undefined,
});

/** A label, one control and its messages. "group" is for a control of several buttons. */
export function Field({
  name,
  label,
  hint,
  error,
  optional,
  group,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  group?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={error ? "field bad" : "field"}>
      <div className="name-row">
        {group ? (
          <span id={`l-${name}`}>{label}</span>
        ) : (
          <label htmlFor={`f-${name}`}>{label}</label>
        )}
        {optional ? <em>Optional</em> : null}
      </div>
      {children}
      {hint ? (
        <p className="hint" id={`h-${name}`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="err" id={`e-${name}`} role="alert">
          <CircleAlert className="i" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
