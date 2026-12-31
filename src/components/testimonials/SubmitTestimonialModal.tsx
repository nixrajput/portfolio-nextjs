"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState, type MouseEvent } from "react";

// The form and what comes with it load when a visitor reaches for the button, and not with the home
// page. Not next/dynamic: a missing file would take the page away.
const load = () => import("./SubmitTestimonialForm");
// A load that fails here is tried again at the click.
const reach = () => void load().catch(() => {});

/**
 * The button and its dialog. The trigger is made here: an element handed in by a server component can
 * arrive as a lazy reference, which takes no props.
 */
export function SubmitTestimonialModal() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Awaited<ReturnType<typeof load>> | null>(null);
  const [busy, setBusy] = useState(false);
  // Without a DialogTrigger, Radix does not know where the focus goes back to.
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  // The form is new at each opening. This says that one was sent already.
  const sent = useRef(false);
  const [already, setAlready] = useState(false);

  async function openForm() {
    setBusy(true);
    try {
      setForm(await load());
      setAlready(sent.current);
      setOpen(true);
    } catch {
      // That page has the same form. A whole load, because the router would need files too.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/testimonials/new");
    } finally {
      setBusy(false);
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
        {busy && (
          <span className="drops" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        )}
      </a>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        {form && (
          <Dialog.Portal>
            <Dialog.Overlay className="share-veil" />
            <Dialog.Content
              className="share-box"
              aria-describedby={undefined}
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                const box = e.target as HTMLElement;
                box.querySelector<HTMLElement>("[data-title]")?.focus({ preventScroll: true });
                form.growFrom(box, opener);
              }}
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                opener?.focus();
              }}
            >
              <form.SubmitTestimonialForm
                dialog
                already={already}
                onSent={() => (sent.current = true)}
              />
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </>
  );
}
