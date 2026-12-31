import type { ReactNode } from "react";

/** The empty state of a list that the admin works off: a drop with a tick. */
export function AllDone({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="none">
      <svg className="drop-ic" viewBox="0 0 96 112" aria-hidden="true">
        <linearGradient id="drop-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand-deep)" />
          <stop offset="1" stopColor="var(--brand-fill)" />
        </linearGradient>
        <path
          d="M48 3c5 18 38 34 38 65a38 38 0 0 1-76 0C10 37 43 21 48 3z"
          fill="url(#drop-fill)"
        />
        <path
          d="M31 69l12 12 23-26"
          fill="none"
          stroke="#fff"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h2>Nothing waits for you</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}
