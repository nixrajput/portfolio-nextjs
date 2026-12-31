"use client";

import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { Crop, Image as ImageIcon, Trash2, User, ZoomIn } from "lucide-react";
import { ErrorLine } from "./Fields";

/** A chosen photo. x and y move its middle, in parts of the side of the square that is cut. */
export type Photo = {
  image: HTMLImageElement;
  url: string;
  zoom: number;
  x: number;
  y: number;
  /** In its place: the crop view is closed. */
  done: boolean;
  /** The cut square as it stands on the card. */
  preview: string;
};

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const MB = 5;
/** The share of the crop view that the round window takes. */
const WINDOW = 0.86;
const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The square of the photo that the window shows, in its own pixels. */
export function areaOf({ image, zoom, x, y }: Photo) {
  const { naturalWidth: w, naturalHeight: h } = image;
  const side = Math.min(w, h) / zoom;
  return {
    x: w / 2 - x * side - side / 2,
    y: h / 2 - y * side - side / 2,
    width: side,
    height: side,
  };
}

/** Holds the middle so that the window never leaves the photo. */
function held(photo: Photo): Photo {
  const { naturalWidth: w, naturalHeight: h } = photo.image;
  const least = Math.min(w, h);
  const limit = (value: number, length: number) => {
    const most = ((length / least) * photo.zoom - 1) / 2;
    return Math.min(most, Math.max(-most, value));
  };
  return { ...photo, x: limit(photo.x, w), y: limit(photo.y, h) };
}

function previewOf(photo: Photo): string {
  const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
  const area = areaOf(photo);
  canvas
    .getContext("2d")!
    .drawImage(photo.image, area.x, area.y, area.width, area.height, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.9);
}

/** Choose, move and zoom, use. It releases every object URL that it makes. */
export function PhotoField({
  photo,
  onChange,
}: {
  photo: Photo | null;
  onChange(photo: Photo | null): void;
}) {
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const put = useRef<HTMLButtonElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const moveAgain = useRef<HTMLButtonElement>(null);
  const grip = useRef<{ x: number; y: number; from: Photo } | null>(null);
  const url = useRef("");
  const loading = useRef("");

  const release = (next = "") => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = next;
  };

  useEffect(
    () => () => {
      for (const ref of [url, loading]) if (ref.current) URL.revokeObjectURL(ref.current);
      // A photo that still loads then knows that nobody waits for it.
      url.current = loading.current = "";
    },
    [],
  );

  const change = (next: Photo) => onChange({ ...next, preview: previewOf(next) });
  const move = (next: Photo) => change(held(next));

  function take(chosen: File | undefined) {
    if (!chosen) return;
    setError("");
    if (!TYPES.includes(chosen.type))
      return setError("Choose a JPG, PNG, WebP, AVIF or GIF photo.");
    if (chosen.size > MB * 1048576) {
      // Rounded up, so that a file just over the limit does not read as the limit.
      const size = (Math.ceil((chosen.size / 1048576) * 10) / 10).toFixed(1);
      return setError(`This photo has ${size} MB. Choose one up to ${MB} MB.`);
    }
    if (loading.current) URL.revokeObjectURL(loading.current);
    const src = (loading.current = URL.createObjectURL(chosen));
    const image = new Image();
    image.onload = () => {
      // Another photo was chosen, or the form is gone.
      if (loading.current !== src) return;
      loading.current = "";
      release(src);
      change({ image, url: src, zoom: 1, x: 0, y: 0, done: false, preview: "" });
    };
    image.onerror = () => {
      if (loading.current !== src) return;
      loading.current = "";
      URL.revokeObjectURL(src);
      setError("We couldn't open this photo. Choose another one.");
    };
    image.src = src;
  }

  function drop() {
    release();
    setError("");
    flushSync(() => onChange(null));
    put.current?.focus();
  }

  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(on);
  };

  const hold = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, y: e.clientY, from: photo! };
  };
  const pull = (e: PointerEvent<HTMLDivElement>) => {
    if (!grip.current) return;
    const { x, y, from } = grip.current;
    const size = e.currentTarget.clientWidth * WINDOW;
    move({ ...photo!, x: from.x + (e.clientX - x) / size, y: from.y + (e.clientY - y) / size });
  };
  const letGo = () => (grip.current = null);

  /** In percent of the view, so that no size has to be read. */
  const placed = ({ image, zoom, x, y }: Photo) => {
    const least = Math.min(image.naturalWidth, image.naturalHeight);
    const share = (length: number) => (length / least) * zoom * WINDOW * 100;
    const width = share(image.naturalWidth);
    const height = share(image.naturalHeight);
    const shift = (move: number, size: number) => -50 + ((move * WINDOW * 100) / size) * 100;
    return {
      width: `${width}%`,
      height: `${height}%`,
      transform: `translate(${shift(x, width)}%, ${shift(y, height)}%)`,
    };
  };

  return (
    <div className={error ? "field bad" : "field"}>
      <input
        ref={file}
        type="file"
        hidden
        accept={TYPES.join()}
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {!photo && (
        <button
          ref={put}
          type="button"
          className={over ? "put over" : "put"}
          aria-describedby={error ? "t-photo-err" : undefined}
          onClick={() => file.current?.click()}
          onDragEnter={drag(true)}
          onDragOver={drag(true)}
          onDragLeave={drag(false)}
          onDrop={(e) => {
            drag(false)(e);
            take(e.dataTransfer.files[0]);
          }}
        >
          <span className="put-face">
            <User className="i" aria-hidden />
          </span>
          <span>
            <b>Add a photo</b>
            <small>JPG, PNG, WebP, AVIF or GIF, up to {MB} MB</small>
          </span>
        </button>
      )}
      {photo && !photo.done && (
        <div className="crop">
          <div
            ref={lens}
            className="look-in"
            tabIndex={0}
            role="group"
            aria-label="Photo. Drag it or use the arrow keys to move it."
            onPointerDown={hold}
            onPointerMove={pull}
            onPointerUp={letGo}
            onPointerCancel={letGo}
            onKeyDown={(e) => {
              const way = MOVES[e.key];
              if (!way) return;
              e.preventDefault();
              move({ ...photo, x: photo.x + way[0] * 0.04, y: photo.y + way[1] * 0.04 });
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt="" draggable={false} style={placed(photo)} />
            <i />
          </div>
          <div className="crop-side">
            <p>Drag the photo to move it.</p>
            <label htmlFor="t-zoom">
              <ZoomIn className="i" aria-hidden />
              Zoom
            </label>
            <input
              type="range"
              id="t-zoom"
              min={1}
              max={3}
              step={0.01}
              value={photo.zoom}
              onChange={(e) => move({ ...photo, zoom: Number(e.target.value) })}
            />
            <div className="acts">
              <button
                type="button"
                className="btn secondary wet"
                onClick={() => {
                  flushSync(() => onChange({ ...photo, done: true }));
                  moveAgain.current?.focus();
                }}
              >
                Use this photo
              </button>
              <button type="button" className="link wet" onClick={drop}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
      {photo?.done && (
        <div className="has">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.preview} alt="Your photo" width={64} height={64} />
          <span>
            <button
              ref={moveAgain}
              type="button"
              className="link wet"
              onClick={() => {
                flushSync(() => onChange({ ...photo, done: false }));
                lens.current?.focus();
              }}
            >
              <Crop className="i" aria-hidden />
              Move or zoom
            </button>
            <button type="button" className="link wet" onClick={() => file.current?.click()}>
              <ImageIcon className="i" aria-hidden />
              Change
            </button>
            <button type="button" className="link wet" onClick={drop}>
              <Trash2 className="i" aria-hidden />
              Remove
            </button>
          </span>
        </div>
      )}
      <ErrorLine id="t-photo-err" text={error} role="alert" />
    </div>
  );
}
