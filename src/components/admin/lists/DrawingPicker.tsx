"use client";

import type { ReactNode } from "react";

export function DrawingPicker({
  label,
  drawings,
  value,
  draw,
  onChange,
}: {
  /** The id of the text that names the group. */
  label: string;
  drawings: [value: string, label: string][];
  value: string;
  draw(value: string): ReactNode;
  onChange(value: string): void;
}) {
  // No drawing, or one that is gone, shows the first on the site.
  const chosen = drawings.some(([key]) => key === value) ? value : drawings[0]![0];
  return (
    <div className="draws" role="group" aria-labelledby={label}>
      {drawings.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === chosen} onClick={() => onChange(key)}>
          <span className="pic">{draw(key)}</span>
          <span>{name}</span>
        </button>
      ))}
    </div>
  );
}
