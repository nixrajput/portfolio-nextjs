"use client";

import { useState } from "react";
import Image from "next/image";
import { Expand } from "lucide-react";
import { ImageLightbox } from "@/components/ui/ImageLightbox";

/** The portrait as a drop. AboutMotion gives it its living edge. */
export function AvatarPortrait({ src, name }: { src: string; name: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="face rise">
        <button
          type="button"
          onClick={(e) => {
            // Safari does not focus a clicked button, and the focus must come back here.
            e.currentTarget.focus();
            setOpen(true);
          }}
          data-covered={open || undefined}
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

      <ImageLightbox
        src={src}
        alt={`Portrait of ${name}`}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
