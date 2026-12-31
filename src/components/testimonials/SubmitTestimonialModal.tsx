"use client";

import { useState, type MouseEvent } from "react";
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
 * The button and its dialog. The trigger is made here: an element handed in by a server component can
 * arrive as a lazy reference, which takes no props. Success state lives here, not in the form, so the
 * whole header/body/footer can swap.
 */
export function SubmitTestimonialModal() {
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

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    // With a modifier the visitor asks for a new tab or window.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (busy) return;
    setOpener(e.currentTarget);
    void openForm();
  }

  return (
    <>
      {/* A link, so that a click before React runs still reaches the form. */}
      <a
        href="/testimonials/new"
        className="btn lit primary"
        aria-haspopup="dialog"
        aria-busy={busy || undefined}
        // Mouse, keyboard and finger: each arrives here before its click.
        onPointerEnter={reach}
        onPointerDown={reach}
        onFocus={reach}
        onClick={handleClick}
      >
        Share your experience
      </a>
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
