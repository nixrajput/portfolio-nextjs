"use client";

import { useState, isValidElement, cloneElement, type ReactElement, type MouseEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/Button";

// The form and what comes with it (the photo cropper, framer-motion) load when a visitor reaches for
// the button, and not with the home page. Not next/dynamic: a missing file would take the page away.
const load = async () => {
  const [form, parts] = await Promise.all([
    import("./SubmitTestimonialForm"),
    import("./TestimonialParts"),
  ]);
  return { ...form, ...parts };
};
// A load that fails here is tried again at the click.
const reach = () => void load().catch(() => {});

/**
 * Controlled rather than `DialogTrigger asChild`: Radix's Slot dropped the trigger Button's
 * gradient className and rendered an invisible button, so the child is cloned instead. Success
 * state lives here, not in the form, so the whole header/body/footer can swap.
 */
export function SubmitTestimonialModal({
  children,
}: {
  children: ReactElement<{
    onClick?: (e: MouseEvent) => void;
    onPointerEnter?: () => void;
    onPointerDown?: () => void;
    onFocus?: () => void;
    "aria-busy"?: boolean;
  }>;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState<Awaited<ReturnType<typeof load>> | null>(null);
  const [busy, setBusy] = useState(false);
  // Without a DialogTrigger, Radix does not know where the focus goes back to.
  const [opener, setOpener] = useState<HTMLElement | null>(null);

  async function openForm() {
    setBusy(true);
    try {
      setForm(await load());
      setOpen(true);
    } catch {
      // That page has the same form. A whole load, because the router would need files too.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/testimonials/new");
    } finally {
      setBusy(false);
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    // Reset to a fresh form once the dialog has closed, so re-opening never
    // shows the previous success panel.
    if (!next) {
      setTimeout(() => {
        setSubmitted(false);
        setSubmitting(false);
      }, 200);
    }
  }

  const trigger = isValidElement(children)
    ? cloneElement(children, {
        // Mouse, keyboard and finger: each arrives here before its click.
        onPointerEnter: reach,
        onPointerDown: reach,
        onFocus: reach,
        "aria-busy": busy || undefined,
        onClick: (e: MouseEvent) => {
          if (busy) return;
          setOpener(e.currentTarget as HTMLElement);
          children.props.onClick?.(e);
          void openForm();
        },
      })
    : children;

  return (
    <>
      {trigger}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        {form && (
          <DialogContent
            className="max-w-2xl"
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              opener?.focus();
            }}
          >
            {submitted ? (
              <>
                <DialogHeader>
                  <DialogTitle>Thank you - truly</DialogTitle>
                </DialogHeader>
                <DialogBody>
                  <form.TestimonialThanks />
                </DialogBody>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="primary" size="md" className="w-full rounded-lg">
                      Close
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </>
            ) : (
              <>
                <DialogHeader>
                  <DialogTitle>Share your experience</DialogTitle>
                </DialogHeader>
                <DialogBody>
                  <form.SubmitTestimonialForm
                    onSuccess={() => setSubmitted(true)}
                    onStateChange={(s) => setSubmitting(s === "submitting")}
                  />
                </DialogBody>
                <DialogFooter>
                  <form.TestimonialSubmitButton
                    submitting={submitting}
                    className="w-full rounded-lg"
                  />
                </DialogFooter>
              </>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
