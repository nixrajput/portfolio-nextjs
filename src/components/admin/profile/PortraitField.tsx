"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CircleAlert, CircleCheck, CloudUpload, Trash2 } from "lucide-react";
import { setProfileAvatar } from "@/app/admin/actions";
import { skin } from "@/components/home/AboutMotion";
import { AvatarPortrait } from "@/components/home/AvatarPortrait";
import { answerOf, errorKind, type ErrorKind, type Failure } from "@/lib/admin-error";
import { FALLBACK_AVATAR } from "@/lib/image-hosts";
import { PICTURE_MAX, PICTURE_TOO_LARGE } from "@/lib/limits";
import { askSignedOut } from "../kit/Ask";
import { toast, toastFailure } from "../kit/Toasts";
import { useQuick } from "../useQuick";
import "@/styles/about.css";
import "@/styles/admin-profile.css";

const TYPES = "image/jpeg,image/png,image/webp,image/avif,image/gif";
/** The width of the picture in admin-profile.css. */
const SIZE = 232;
// The same outline as on the site, at rest.
const EDGE = { near: skin(SIZE, 2.6, 0), far: skin(SIZE, 4.4, 2) };

const SORRY: Partial<Record<ErrorKind, string>> = {
  offline: "You are offline. Your portrait is not saved.",
  "signed-out": "You are signed out. Log in, then try again.",
};

/** The newest choice wins, also over an upload that he left running when he went to another page. */
let turn = 0;

const tooLarge: Failure = { ok: false, kind: "invalid", message: PICTURE_TOO_LARGE };

/** XMLHttpRequest, because fetch does not tell how much is sent. */
function upload(file: File, onPart: (part: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("folder", "avatar");
    const call = new XMLHttpRequest();
    call.open("POST", "/api/admin/upload");
    call.responseType = "json";
    call.upload.onprogress = (e) => e.total && onPart(e.loaded / e.total);
    call.onload = () => {
      if (call.status === 201) resolve(call.response.url);
      else if (call.status === 401) reject({ ok: false, kind: "signed-out" });
      // The host refuses a large file before our code runs.
      else if (call.status === 413) reject(tooLarge);
      else reject(new Error(`The upload answered ${call.status}`));
    };
    call.onerror = () => reject(new TypeError("The upload got no answer"));
    call.send(body);
  });
}

/**
 * The only writer of profile.avatarUrl. It saves as soon as the file is uploaded and is no part of
 * the form, so a save of the form cannot put the old portrait back.
 */
export function PortraitField({
  url,
  name,
  onSaved,
}: {
  url: string | null;
  name: string;
  onSaved: (url: string | null) => void;
}) {
  /** How much of the file is sent, from 0 to 1. Null: nothing is on its way. */
  const [part, setPart] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<{ text: string; again?: () => void } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const quick = useQuick();
  const busy = part !== null;
  useEffect(() => {
    if (!busy) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stop);
    return () => removeEventListener("beforeunload", stop);
  }, [busy]);

  async function take(file: File) {
    setDone(false);
    setError(null);
    if (!TYPES.split(",").includes(file.type))
      return setError({ text: "Choose a JPG, PNG, WebP, AVIF or GIF photo." });
    if (file.size >= PICTURE_MAX) return setError({ text: PICTURE_TOO_LARGE });
    const mine = ++turn;
    setPart(0);
    let kind: ErrorKind | null = null;
    let message = "";
    try {
      const next = await upload(file, setPart);
      if (mine !== turn) return;
      const result = await answerOf(() => setProfileAvatar(next));
      if (result.ok) {
        onSaved(next);
        setDone(true);
        // It also takes the place of "Portrait removed", whose Undo would bring the older one back.
        toast("Portrait saved", undefined, "portrait");
      } else ({ kind, message } = result);
    } catch (cause) {
      kind = errorKind(cause);
      message = (cause as Error).message;
    }
    setPart(null);
    if (!kind || mine !== turn) return;
    const text =
      kind === "invalid" ? message : (SORRY[kind] ?? "We couldn't save your portrait. Try again.");
    // He went to another page meanwhile.
    if (!input.current) return toastFailure(text);
    if (kind === "signed-out") await askSignedOut();
    // The same file would be refused again.
    if (kind === "invalid") return setError({ text });
    setError({
      text,
      again: () => void take(file),
    });
  }

  function remove() {
    const old = url;
    turn++;
    setDone(false);
    setError(null);
    // The button goes away, and the focus would go with it.
    change.current?.focus();
    void quick({
      apply: () => onSaved(null),
      back: () => onSaved(old),
      save: () => setProfileAvatar(null),
      undo: () => setProfileAvatar(old),
      done: "Portrait removed",
      about: "portrait",
      sorry: "We couldn't remove your portrait",
    });
  }

  const percent = Math.round((part ?? 0) * 100);

  return (
    <section className="pp portrait" aria-labelledby="t-face">
      <h2 id="t-face">Portrait</h2>
      <p>
        In &quot;About&quot;. It is saved as soon as you upload it.
        {url ? null : " Without one, your site shows the built-in picture."}
      </p>
      <div className="face-line">
        <AvatarPortrait src={url ?? FALLBACK_AVATAR} name={name} edge={EDGE}>
          {busy ? (
            <span className="full" style={{ "--p": part } as CSSProperties}>
              <output>{percent}%</output>
            </span>
          ) : null}
        </AvatarPortrait>
        <div className="acts">
          <button
            ref={change}
            type="button"
            className="btn secondary wet"
            aria-disabled={busy}
            onClick={() => busy || input.current?.click()}
          >
            <CloudUpload className="i" aria-hidden />
            {busy ? "Uploading" : url ? "Change" : "Upload"}
          </button>
          {url && !busy ? (
            <button type="button" className="link wet" onClick={remove}>
              <Trash2 className="i" aria-hidden />
              Remove
            </button>
          ) : null}
        </div>
      </div>
      {done ? (
        <p className="state">
          <CircleCheck className="i" aria-hidden />
          Saved
        </p>
      ) : null}
      {error ? (
        <div className="err" role="alert">
          <CircleAlert className="i" aria-hidden />
          <span>{error.text}</span>
          {error.again ? (
            <button type="button" className="link wet" onClick={error.again}>
              Try again
            </button>
          ) : null}
        </div>
      ) : null}
      <input
        ref={input}
        type="file"
        accept={TYPES}
        aria-label="Choose a portrait"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void take(file);
        }}
      />
    </section>
  );
}
