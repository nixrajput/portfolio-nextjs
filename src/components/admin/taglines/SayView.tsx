import { heavy, Says } from "@/components/home/Says";
import { TAGLINE_MAX } from "@/lib/limits";
import "@/styles/admin-taglines.css";

/** Section 2 with the words that are typed, full of liquid. */
export function SayView({ text }: { text: string }) {
  return (
    <div
      className={`say-view ${heavy.variable}`}
      role="img"
      aria-label="Preview of the second section"
    >
      <Says text={text.trim().slice(0, TAGLINE_MAX) || "Your tagline"} />
    </div>
  );
}
