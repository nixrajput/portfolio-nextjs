"use client";

import { useCallback, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { pathOf, type Point } from "@/lib/liquid/outline";
import { fly, type Look } from "./ProjectsMotion";

const { abs, max, min } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (t: number, a: number, b: number) => min(1, max(0, (t - a) / (b - a)));

/** pic: the picture on the page that was clicked. ratio: its width to its height. */
export type Opened = { pic: HTMLElement; ratio: number };

/**
 * The picture covers the moving shape, which starts as the living edge of the portrait and ends as a
 * rectangle that the frame rounds into the leaf.
 */
function photoLook(box: HTMLElement, pic: HTMLElement): Look {
  const find = (name: string) => box.querySelector<HTMLElement>(name)!;
  const [sheet, twin, panel, frame, small, shut] = [
    ".sheet",
    ".twin",
    ".panel",
    ".frame",
    ".lo",
    ".shut",
  ].map(find) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const img = pic.querySelector("img")!;
  // The small picture is loaded already, so it stands in until the large one is there.
  const copy = img.cloneNode() as HTMLImageElement;
  // One plain address, the loaded one, so that the browser asks for nothing.
  copy.removeAttribute("srcset");
  copy.removeAttribute("sizes");
  copy.loading = "eager";
  copy.src = img.currentSrc || img.src;
  copy.alt = "";
  copy.style.transform = "";
  small.replaceChildren(copy);
  // The light on the portrait fades on the way.
  twin.replaceChildren(pic.querySelector(".shine")!.cloneNode());
  Object.assign(twin.style, { width: `${pic.offsetWidth}px`, height: `${pic.offsetHeight}px` });

  // The control points of the living edge (lib/liquid/outline.ts), in halves of the picture from its
  // middle. Without motion there is none, and nothing flies.
  const half = pic.offsetWidth / 2;
  const edge = Array.from(
    pic.style.clipPath.matchAll(/Q\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g),
    (m): Point => [Number(m[1]) / half - 1, Number(m[2]) / half - 1],
  );
  // The layers of the drop behind the picture go while it is away, and are there when it lands.
  const layers = Array.from(pic.parentElement!.querySelectorAll<HTMLElement>(":scope > i"));
  const show = (opacity: string) => layers.forEach((layer) => (layer.style.opacity = opacity));
  // The depth that the mouse gave the picture. It rests while the view is open.
  let still: DOMMatrix | undefined;

  return {
    paint(q, l, t, r, b) {
      const w = (r - l) / 2;
      const h = (b - t) / 2;
      const [cx, cy] = [l + w, t + h];
      if (edge.length)
        sheet.style.clipPath = `path("${pathOf(
          edge.map(([x, y]) => {
            // Where the ray through the point leaves the square, a little outside it.
            const k = max(abs(x), abs(y)) / 1.02;
            return [cx + mix(x, x / k, q) * w, cy + mix(y, y / k, q) * h];
          }),
        )}")`;
      still ??= new DOMMatrix(getComputedStyle(img).transform);
      const home = panel.getBoundingClientRect();
      const scale = max((2 * w) / home.width, (2 * h) / home.height) * mix(still.a, 1, q);
      const dx = cx + still.e * (1 - q) - home.left - home.width / 2;
      const dy = cy + still.f * (1 - q) - home.top - home.height / 2;
      frame.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
      twin.style.transform = `translate(${l}px,${t}px)`;
      const near = 1 - part(q, 0, 0.35);
      twin.style.opacity = String(near);
      show(String(near));
      // Not before the shape holds the corner that the button stands in.
      shut.style.opacity = String(part(q, 0.7, 1));
    },
    rest() {
      frame.style.transform = "";
      twin.style.opacity = "0";
      show("0");
      shut.style.opacity = "1";
    },
    off: () => show(""),
  };
}

/** The portrait in full. It grows out of its place and flows back, like quick view. */
export function PortraitView({
  view,
  src,
  alt,
  onClosed,
}: {
  view: Opened | null;
  src: string;
  alt: string;
  onClosed: () => void;
}) {
  const flight = useRef<ReturnType<typeof fly>>(null);
  const opener = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; time: number }>(null);
  const [loaded, setLoaded] = useState<number>();
  const pic = view?.pic;

  const start = useCallback(
    (box: HTMLDivElement | null) => {
      if (!box || !pic) return;
      opener.current = pic.closest("button");
      const made = fly(box, pic, onClosed, photoLook(box, pic));
      flight.current = made;
      return () => made.off();
    },
    [pic, onClosed],
  );

  // A finger pulls the photo down, and the photo follows it.
  const release = (event: PointerEvent, cancelled: boolean) => {
    const from = drag.current;
    drag.current = null;
    if (!from) return;
    const sheet = panel.current!.parentElement!;
    const far = event.clientY - from.y;
    // A long pull or a quick flick closes it.
    const gone = far > 90 || (far > 30 && far / (event.timeStamp - from.time) > 0.5);
    if (!cancelled && gone) {
      const at = sheet.querySelector(".frame")!.getBoundingClientRect();
      sheet.style.translate = "";
      flight.current?.close(at);
    } else {
      sheet.style.transition = "translate 0.25s var(--out)";
      sheet.style.translate = "";
    }
  };

  // The ratio of the large picture counts, when the small one was not there at the click.
  const ratio = loaded ?? view?.ratio ?? 1;

  return (
    <Dialog.Root open={view !== null} onOpenChange={(open) => !open && flight.current?.close()}>
      {view && (
        <Dialog.Portal>
          <Dialog.Content
            className="quick photo"
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              panel.current?.focus({ preventScroll: true });
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              opener.current?.focus({ preventScroll: true });
            }}
            onClick={(event) => {
              const target = event.target as Element;
              // The second click of a double click on the portrait lands beside the photo.
              const beside = event.detail < 2 && !panel.current?.contains(target);
              if (beside || target.closest(".shut")) flight.current?.close();
            }}
            onPointerDown={(event) => {
              // A zoomed page is moved with the finger, not the photo.
              const finger =
                event.pointerType === "touch" &&
                event.isPrimary &&
                window.visualViewport!.scale <= 1;
              // A second finger ends the pull: it is a pinch.
              if (!finger) release(event, true);
              else drag.current = { y: event.clientY, time: event.timeStamp };
            }}
            onPointerMove={(event) => {
              if (!drag.current || !event.isPrimary) return;
              const sheet = panel.current!.parentElement!;
              sheet.style.transition = "";
              sheet.style.translate = `0 ${max(0, event.clientY - drag.current.y)}px`;
            }}
            onPointerUp={(event) => release(event, false)}
            onPointerCancel={(event) => release(event, true)}
          >
            <Dialog.Title className="vh">{alt}</Dialog.Title>
            <div ref={start} className="contents">
              <div className="scrim" />
              <div className="sheet">
                <div className="twin" aria-hidden="true" />
                <div
                  ref={panel}
                  className="panel"
                  tabIndex={-1}
                  style={{ "--ratio": ratio } as CSSProperties}
                >
                  <div className="frame">
                    <div className="lo" aria-hidden="true" />
                    <Image
                      src={src}
                      alt={alt}
                      fill
                      quality={90}
                      sizes={`min(800px, 100vw, ${Math.ceil(88 * ratio)}vh)`}
                      draggable={false}
                      onLoad={(event) => {
                        const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
                        if (w && h) setLoaded(w / h);
                      }}
                    />
                  </div>
                  <button type="button" className="shut wet" aria-label="Close">
                    <X className="i" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  );
}
