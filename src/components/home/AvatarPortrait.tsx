"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import { Expand } from "lucide-react";
import { PortraitView, type Opened } from "./PortraitView";

/** The portrait as a drop. AboutMotion gives it its living edge. */
export function AvatarPortrait({ src, name }: { src: string; name: string }) {
  const [view, setView] = useState<Opened | null>(null);
  const close = useCallback(() => setView(null), []);

  return (
    <>
      <div className="face rise">
        <button
          type="button"
          onClick={(e) => {
            // Safari does not focus a clicked button, and the focus must come back here.
            e.currentTarget.focus();
            const pic = e.currentTarget.querySelector<HTMLElement>(".pic")!;
            const img = pic.querySelector("img")!;
            setView({ pic, ratio: img.naturalWidth / img.naturalHeight || 1 });
          }}
          data-covered={view ? true : undefined}
          aria-haspopup="dialog"
          aria-label={`View portrait of ${name} full size`}
        >
          <i className="far" />
          <i className="bead1" />
          <i className="near" />
          <span className="pic">
            <Image
              src={src}
              alt={`Portrait of ${name}`}
              fill
              quality={90}
              sizes="(min-width: 1572px) 440px, (min-width: 1036px) 28vw, (min-width: 800px) 290px, 330px"
              className="object-cover"
            />
            <i className="shine" />
          </span>
          <span className="open">
            <Expand aria-hidden /> View
          </span>
        </button>
      </div>

      <PortraitView view={view} src={src} alt={`Portrait of ${name}`} onClosed={close} />
    </>
  );
}
