import localFont from "next/font/local";
import { Fragment, type CSSProperties } from "react";
import { sayLines, widthOf } from "@/lib/say";

// A static weight, because the outline of the variable font shows its overlaps. All of its letters.
export const heavy = localFont({
  src: "../../../node_modules/geist/dist/fonts/geist-sans/Geist-UltraBlack.woff2",
  weight: "800",
  display: "block",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-say",
});

/** The sentence of section 2 in its lines, with the numbers that its size comes from. */
export function Says({ text }: { text: string }) {
  const { lines, width, few } = sayLines(text);
  const words = lines.flat();
  // Longest line and number of lines. A phone gives each of a few words its own line.
  const size = {
    "--c": width,
    "--l": lines.length,
    "--pc": few ? widthOf(words) : width,
    "--pl": few ? words.length : lines.length,
  } as CSSProperties;

  return (
    <span className={few ? "says few" : "says"} style={size}>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span>
            {line.length > 1
              ? line.map((word, j) => (
                  <Fragment key={j}>
                    {j > 0 && " "}
                    <span>{word}</span>
                  </Fragment>
                ))
              : line[0]}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
