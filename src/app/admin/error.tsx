"use client";

import { useEffect, useSyncExternalStore, startTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RefreshCw, TriangleAlert, WifiOff } from "lucide-react";

const WHAT: Record<string, string> = {
  "/admin": "your dashboard",
  "/admin/profile": "your profile",
  "/admin/projects": "your projects",
  "/admin/settings": "your settings",
  "/admin/testimonials": "your testimonials",
};

export default function AdminError({ error, reset }: { error: Error; reset: () => void }) {
  const what = WHAT[usePathname()] ?? "this list";
  const router = useRouter();
  const offline = useSyncExternalStore(
    (changed) => {
      addEventListener("online", changed);
      addEventListener("offline", changed);
      return () => {
        removeEventListener("online", changed);
        removeEventListener("offline", changed);
      };
    },
    () => !navigator.onLine,
    () => false,
  );
  useEffect(() => console.error(error), [error]);
  const Icon = offline ? WifiOff : TriangleAlert;
  return (
    <div className="none" role="alert">
      <Icon className="i" aria-hidden />
      <h2>{offline ? "You are offline" : `We couldn't load ${what}`}</h2>
      <p>{offline ? "Connect again, then try once more." : "Your content is safe. Try again."}</p>
      <button
        type="button"
        className="btn primary lit"
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        <RefreshCw className="i" aria-hidden />
        Try again
      </button>
    </div>
  );
}
