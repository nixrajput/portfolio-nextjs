import "@/styles/drop.css";
import localFont from "next/font/local";
import { Fragment, type CSSProperties } from "react";
import { sayLines, widthOf } from "@/lib/say";
import { DropMotion } from "./DropMotion";

// A static weight, because the outline of the variable font shows its overlaps. All of its letters.
const heavy = localFont({
  src: "../../../node_modules/geist/dist/fonts/geist-sans/Geist-UltraBlack.woff2",
  weight: "800",
  display: "block",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-say",
});

/** Section 2: the sentence in big letters, and the dot of the logo that grows over it. */
export function Drop({ text }: { text: string }) {
  const { lines, width, few } = sayLines(text);
  const words = lines.flat();
  // Longest line and number of lines. A phone gives each of a few words its own line.
  const size = {
    "--c": width,
    "--l": lines.length,
    "--pc": few ? widthOf(words) : width,
    "--pl": few ? words.length : lines.length,
  } as CSSProperties;

  const says = (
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

  return (
    <DropMotion className={`drop ${heavy.variable}`}>
      <div className="pin">
        <p className="say">{says}</p>
        <i className="halo" aria-hidden="true" />
        <div className="sea" aria-hidden="true">
          <i className="tint" />
          <i className="glint" />
          <div className="say">{says}</div>
        </div>
      </div>
    </DropMotion>
  );
}
