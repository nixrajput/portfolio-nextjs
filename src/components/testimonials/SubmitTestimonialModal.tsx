"use client";

import { useState, isValidElement, cloneElement, type ReactElement, type MouseEvent } from "react";
import dynamic from "next/dynamic";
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
// the button, and not with the home page.
const loadForm = () => import("./SubmitTestimonialForm");
const loadParts = () => import("./TestimonialParts");
const SubmitTestimonialForm = dynamic(() => loadForm().then((m) => m.SubmitTestimonialForm));
const TestimonialSubmitButton = dynamic(() => loadParts().then((m) => m.TestimonialSubmitButton));
const TestimonialThanks = dynamic(() => loadParts().then((m) => m.TestimonialThanks));
const reach = () => void Promise.all([loadForm(), loadParts()]);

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
  }>;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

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
        onClick: (e: MouseEvent) => {
          children.props.onClick?.(e);
          setOpen(true);
        },
      })
    : children;

  return (
    <>
      {trigger}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-2xl">
          {submitted ? (
            <>
              <DialogHeader>
                <DialogTitle>Thank you - truly</DialogTitle>
              </DialogHeader>
              <DialogBody>
                <TestimonialThanks />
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
                <SubmitTestimonialForm
                  onSuccess={() => setSubmitted(true)}
                  onStateChange={(s) => setSubmitting(s === "submitting")}
                />
              </DialogBody>
              <DialogFooter>
                <TestimonialSubmitButton submitting={submitting} className="w-full rounded-lg" />
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
