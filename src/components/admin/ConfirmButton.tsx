"use client";

import { useState, useTransition, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { cn } from "@/utils/cn";
import { gradientButtonBase } from "@/components/admin/styles";

type Tone = "danger" | "brand" | "neutral";

const toneClasses: Record<Tone, string> = {
  danger: "bg-red-600 text-white hover:bg-red-700",
  neutral: "border-border bg-surface text-foreground hover:bg-surface-2 border",
  brand: gradientButtonBase,
};

/**
 * Use for every admin action that mutates or destroys data. `onConfirm` may be a server
 * action, so it runs inside a transition and the row refreshes when it resolves.
 */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  tone = "danger",
  onConfirm,
  className,
}: {
  children: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: Tone;
  onConfirm: () => unknown;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={isPending}
        className={className}
      >
        {children}
      </button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialogCancel
              className={cn(
                "border-border bg-surface text-foreground hover:bg-surface-2 rounded-lg border px-4 py-2 text-sm font-medium transition",
              )}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => startTransition(async () => void (await onConfirm()))}
              className={cn(
                "rounded-lg px-4 py-2 text-sm font-medium transition",
                toneClasses[tone],
              )}
            >
              {confirmLabel}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
