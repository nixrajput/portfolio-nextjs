"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CloudUpload, Image as ImageIcon } from "lucide-react";

const TYPES = "image/svg+xml,image/png,image/jpeg,image/webp,image/avif,image/gif";
const MB = 1024 * 1024;

/** Why the upload did not work. The server names the rule that a file breaks with 400. */
function reason(status: number, answer: { error?: string } | null): string {
  if (status === 0) return "You are offline. Connect again, then choose the file once more.";
  if (status === 401) return "You are signed out. Log in in a new tab, then choose the file again.";
  if (status === 413) return "This file is too large. Choose a smaller one.";
  return (status === 400 && answer?.error) || "We couldn't upload this file. Try again.";
}

/**
 * Uploads an icon. Until the new one is stored, the value stays the old one and "onBusy" says that
 * the form has to wait. Closing the form stops the upload.
 */
export function IconField({
  id,
  label,
  value,
  children,
  onChange,
  onBusy,
  onError,
}: {
  id: string;
  /** The id of the text that names the field. */
  label: string;
  value: string;
  /** The icon as the site shows it. */
  children: ReactNode;
  onChange(url: string): void;
  onBusy(busy: boolean): void;
  onError(message: string): void;
}) {
  const [part, setPart] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const running = useRef<XMLHttpRequest | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  function upload(chosen: File) {
    onError("");
    if (!TYPES.split(",").includes(chosen.type))
      return onError("Choose an SVG, PNG, JPG, WebP, AVIF or GIF.");
    if (chosen.size > 5 * MB)
      return onError(`This file has ${(chosen.size / MB).toFixed(1)} MB. Choose one up to 5 MB.`);
    const body = new FormData();
    body.append("file", chosen);
    body.append("folder", "skills");
    // Not fetch: it does not tell how much is sent.
    const request = (running.current = new XMLHttpRequest());
    request.open("POST", "/api/admin/upload");
    request.responseType = "json";
    request.upload.onprogress = (e) => setPart(e.total ? e.loaded / e.total : 0);
    request.onload = request.onerror = () => {
      running.current = null;
      setPart(null);
      onBusy(false);
      const { status, response } = request;
      if (status === 201 && response?.url) onChange(response.url);
      else onError(reason(status, response));
    };
    setPart(0);
    onBusy(true);
    request.send(body);
  }

  if (part !== null) {
    const percent = Math.round(part * 100);
    return (
      <div
        className="load"
        style={{ "--p": part } as CSSProperties}
        role="progressbar"
        aria-label="Upload"
        aria-valuenow={percent}
      >
        <span>Uploading</span>
        <output>{percent}%</output>
      </div>
    );
  }
  return (
    <div className="icon-up">
      {value ? (
        children
      ) : (
        <span className="icon-box">
          <ImageIcon aria-hidden />
        </span>
      )}
      <div>
        <button
          id={id}
          type="button"
          className="btn sm secondary wet"
          aria-describedby={`${label} ${id}-h ${id}-e`}
          onClick={() => file.current!.click()}
        >
          <CloudUpload className="i" aria-hidden />
          {value ? "Change" : "Upload"}
        </button>
        <p className="hint" id={`${id}-h`}>
          SVG stays sharp, up to 50 KB. PNG, JPG, WebP, AVIF and GIF work too, up to 5 MB.
        </p>
      </div>
      <input
        ref={file}
        type="file"
        accept={TYPES}
        hidden
        data-testid="icon-file"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          if (chosen) upload(chosen);
          e.target.value = "";
        }}
      />
    </div>
  );
}
