"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PREVIEW_PATH } from "@/lib/preview-page";

/** What belongs to a visit: analytics, and the jump to a hash. The preview is no visit. */
export function NotInPreview({ children }: { children: ReactNode }) {
  return usePathname() === PREVIEW_PATH ? null : children;
}
