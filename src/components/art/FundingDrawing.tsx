import { useId } from "react";
import type { FUNDING_DRAWINGS } from "@/lib/schemas";
import "@/styles/art.css";

/* The vessels: the outline with the liquid inside, and the lines that only belong to the glass. */
const VESSELS: Record<(typeof FUNDING_DRAWINGS)[number], readonly [string, string]> = {
  heart: [
    "M44 72C24 56 8 44 8 27 8 14 18 7 28 7c7 0 13 4 16 10 3-6 9-10 16-10 10 0 20 7 20 20 0 17-16 29-36 45z",
    "",
  ],
  cup: [
    "M10 26h54v26a18 18 0 0 1-18 18H28a18 18 0 0 1-18-18z",
    "M64 32h6a9 9 0 0 1 0 20h-6M24 18c-4-5 4-7 0-13M37 18c-4-5 4-7 0-13M50 18c-4-5 4-7 0-13",
  ],
  mug: ["M20 22h48l-6 46a5 5 0 0 1-5 4H31a5 5 0 0 1-5-4z", "M15 22h58M22 22l3-12h38l3 12"],
};
const LIQUID = "M-90 2q11-9 22 0t22 0 22 0 22 0 22 0 22 0 22 0 22 0v90H-90z";

/** The vessel of a funding link. None, or one that is gone, shows the first. */
export default function FundingDrawing({ drawing }: { drawing: string | null }) {
  const id = useId();
  const key = Object.keys(VESSELS).find((name) => name === drawing) ?? "heart";
  const [outline, more] = VESSELS[key as keyof typeof VESSELS];
  return (
    <svg className="cupful" viewBox="0 0 88 80" width="88" height="80" aria-hidden="true">
      <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--brand-deep)" />
        <stop offset="1" stopColor="var(--brand-fill)" />
      </linearGradient>
      <clipPath id={`${id}c`}>
        <path d={outline} />
      </clipPath>
      <path className="inside" d={outline} />
      <g clipPath={`url(#${id}c)`}>
        <g className="level">
          <path className="run" d={LIQUID} fill={`url(#${id}g)`} />
        </g>
      </g>
      <path className="glass" d={outline + more} />
    </svg>
  );
}
