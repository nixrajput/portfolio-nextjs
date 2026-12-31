"use client";

import { useState, type ReactNode } from "react";

/** A photo, and in its place the children when it does not load. */
export function Portrait({ src, children }: { src: string; children: ReactNode }) {
  const [gone, setGone] = useState(false);
  if (gone) return children;
  return (
    // Stored at 256px already, and the form shows a blob: address here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={220}
      height={220}
      loading="lazy"
      // A photo can fail before the script arrives, and then no error event comes.
      ref={(img) => {
        if (img?.complete && !img.naturalWidth) setGone(true);
      }}
      onError={() => setGone(true)}
    />
  );
}
