"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { HomeSections } from "@/components/home/HomeSections";
import type { HomeData } from "@/lib/home-data";
import { DEFAULT_PALETTE } from "@/lib/palettes";
import { mergeDraft, PLACES, previewDraftSchema, type PreviewDraft } from "@/lib/preview";
import { PREVIEW_READY } from "@/lib/preview-page";
import "@/styles/preview.css";

/** Puts the look on this document only, and holds it against the saved one. */
function wear({ dark, palette }: NonNullable<PreviewDraft["look"]>): () => void {
  const root = document.documentElement;
  const set = (name: string, scheme: string, colours: string | undefined) => {
    if (!root.classList.contains(name)) {
      root.classList.remove("light", "dark");
      root.classList.add(name);
      root.style.colorScheme = scheme;
    }
    if (root.dataset.palette === colours) return;
    if (colours) root.dataset.palette = colours;
    else delete root.dataset.palette;
  };
  const nameOf = (isDark: boolean) => (isDark ? "dark" : "light");
  const before = [nameOf(root.classList.contains("dark")), root.dataset.palette] as const;
  const mine = nameOf(dark);
  const hold = () => set(mine, mine, palette === DEFAULT_PALETTE ? undefined : palette);
  hold();
  // next-themes and usePalette follow the storage that the frame shares with the admin panel.
  const eye = new MutationObserver(hold);
  eye.observe(root, { attributeFilter: ["class", "data-palette"] });
  return () => {
    eye.disconnect();
    set(before[0], before[0], before[1]);
  };
}

/** Not scrollIntoView: it also scrolls the admin page around the frame. */
function go(at: string) {
  const until = PLACES.findIndex((id) => id === at) + 1;
  const el = PLACES.slice(0, until)
    .map((id) => document.getElementById(id))
    .findLast((found) => found);
  if (!el) return;
  const box = el.getBoundingClientRect();
  // At the end of section 2 the drop covers the screen.
  const pin = el.id === "drop" ? el.querySelector<HTMLElement>(".pin") : null;
  const into = pin ? box.height - pin.offsetHeight : 0;
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  window.scrollTo({ top: box.top + window.scrollY + into - margin, behavior: "instant" });
}

/** The real home page. It shows a draft that the admin page around it sends. */
export function PreviewHome({ data }: { data: HomeData }) {
  const [draft, setDraft] = useState<PreviewDraft>({});
  const shown = useMemo(() => mergeDraft(data, draft), [data, draft]);
  const { look, at } = draft;
  const dark = look?.dark;
  const palette = look?.palette;

  useEffect(() => {
    const hear = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== window.parent) return;
      const read = previewDraftSchema.safeParse(event.data);
      if (read.success) setDraft(read.data);
    };
    addEventListener("message", hear);
    window.parent.postMessage(PREVIEW_READY, location.origin);
    return () => removeEventListener("message", hear);
  }, []);

  useLayoutEffect(() => {
    if (dark === undefined || !palette) return;
    return wear({ dark, palette });
  }, [dark, palette]);

  useEffect(() => {
    if (!at) return;
    // Also when a section comes later or grows. Only this scrolls the frame (preview.css).
    const eye = new ResizeObserver(() => go(at));
    eye.observe(document.body);
    go(at);
    return () => eye.disconnect();
  }, [at]);

  return (
    <div className="framed" inert>
      <HomeSections data={shown} />
    </div>
  );
}
