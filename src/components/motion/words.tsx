import { Fragment, type CSSProperties } from "react";

// Not \s: a non-breaking space holds its two sides together.
export const splitWords = (text: string) => text.split(/[ \t\r\n]+/).filter(Boolean);

/** The text as one span per word. --i counts from "from", for effects that run word by word. */
export function words(text: string, from = 0) {
  return splitWords(text).map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="w" style={{ "--i": from + i } as CSSProperties}>
        {word}
      </span>
    </Fragment>
  ));
}
