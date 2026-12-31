"use client";

import { useEffect, useRef, useState } from "react";
import { useMounted } from "@/hooks/useMounted";
import type { PreviewDraft } from "@/lib/preview";
import { PREVIEW_PATH, PREVIEW_READY } from "@/lib/preview-page";
import "@/styles/site-frame.css";

const WAIT = 80;
const LATE = 15_000;

/** The real home page, small, with a draft in it that is not saved yet. */
export function SiteFrame({ draft, title }: { draft: PreviewDraft; title: string }) {
  const mounted = useMounted();
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(draft);
  const timer = useRef(0);
  const [ready, setReady] = useState(false);
  const [late, setLate] = useState(false);

  useEffect(() => {
    latest.current = draft;
    // Not started anew by each change, or a key that is held down would stop the preview.
    if (ready) timer.current ||= window.setTimeout(send, WAIT);

    function send() {
      timer.current = 0;
      frame.current?.contentWindow?.postMessage(latest.current, location.origin);
    }
  }, [draft, ready]);

  useEffect(() => {
    const hear = ({ origin, source, data }: MessageEvent) => {
      const site = frame.current?.contentWindow;
      if (origin !== location.origin || !site || source !== site || data !== PREVIEW_READY) return;
      site.postMessage(latest.current, location.origin);
      setReady(true);
    };
    addEventListener("message", hear);
    return () => removeEventListener("message", hear);
  }, []);

  useEffect(() => {
    if (ready) return;
    const wait = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(wait);
  }, [ready]);

  useEffect(() => {
    if (!mounted) return;
    const fit = () => {
      const site = frame.current;
      if (site) site.style.transform = `scale(${box.current!.clientWidth / site.offsetWidth})`;
    };
    const eye = new ResizeObserver(fit);
    eye.observe(box.current!);
    fit();
    return () => eye.disconnect();
  }, [mounted]);

  return (
    <div ref={box} className="site-frame">
      {!ready && (
        <p>
          {late
            ? "We couldn't load the preview. Save your changes, then reload the page."
            : "Loading the preview."}
        </p>
      )}
      {/* Only in the browser: in the server HTML it could be ready before this page listens. */}
      {mounted && <iframe ref={frame} src={PREVIEW_PATH} title={title} tabIndex={-1} inert />}
    </div>
  );
}
