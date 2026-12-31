"use client";

import { useEffect, useRef } from "react";

/**
 * Fields that drive a hidden input from React state change its DOM value without any native event,
 * so the form-level `input` listener of useDirtyForm never hears them, for example after an
 * upload. Returns a ref to put on the hidden input; it re-announces on change.
 */
export function useAnnounceValue(value: string) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.dispatchEvent(new Event("input", { bubbles: true }));
  }, [value]);
  return ref;
}
