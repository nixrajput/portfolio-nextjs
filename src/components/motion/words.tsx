import { Fragment, type CSSProperties } from "react";

/** The text as one span per word. --i counts from "from", for effects that run word by word. */
export function words(text: string, from = 0) {
  return text
    .trim()
    .split(/\s+/)
    .map((word, i) => (
      <Fragment key={i}>
        {i > 0 && " "}
        <span className="w" style={{ "--i": from + i } as CSSProperties}>
          {word}
        </span>
      </Fragment>
    ));
}
