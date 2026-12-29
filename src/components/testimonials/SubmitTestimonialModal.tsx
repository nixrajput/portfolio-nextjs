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
import { SubmitTestimonialForm } from "./SubmitTestimonialForm";
import { TestimonialSubmitButton, TestimonialThanks } from "./TestimonialParts";

/**
 * Controlled rather than `DialogTrigger asChild`: Radix's Slot dropped the trigger Button's
 * gradient className and rendered an invisible button, so the child is cloned instead. Success
 * state lives here, not in the form, so the whole header/body/footer can swap.
 */
export function SubmitTestimonialModal({
  children,
}: {
  children: ReactElement<{ onClick?: (e: MouseEvent) => void }>;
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
