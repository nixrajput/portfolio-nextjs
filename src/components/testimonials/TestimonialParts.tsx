"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMounted } from "@/hooks/useMounted";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { TESTIMONIAL_FORM_ID } from "./SubmitTestimonialForm";

export function TestimonialSubmitButton({
  submitting,
  className,
}: {
  submitting: boolean;
  className?: string;
}) {
  // Disabled until React runs: a native submit would put the email address in the URL.
  const mounted = useMounted();
  return (
    <Button
      type="submit"
      form={TESTIMONIAL_FORM_ID}
      variant="primary"
      size="md"
      disabled={!mounted || submitting}
      className={className}
    >
      {submitting ? "Submitting…" : "Submit testimonial"}
    </Button>
  );
}

export function TestimonialThanks() {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col items-center gap-5 py-4 text-center">
      <motion.span
        initial={reduce ? false : { scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 18 }}
        className="relative grid size-16 place-items-center rounded-full"
      >
        <span className="absolute inset-0 rounded-full bg-(image:--gradient-brand) opacity-90" />
        <Check className="relative h-8 w-8 text-white" strokeWidth={2.5} aria-hidden />
      </motion.span>

      <div className="space-y-2">
        <p className="text-foreground text-lg leading-snug font-semibold">Your words mean a lot.</p>
        <p className="text-muted mx-auto max-w-sm text-sm leading-relaxed">
          I read every testimonial myself before it goes live. Once I&apos;ve had a chance to review
          yours, it&apos;ll appear right here on the site - usually within a day or two. Thank you
          for taking the time to share it.
        </p>
      </div>
    </div>
  );
}
