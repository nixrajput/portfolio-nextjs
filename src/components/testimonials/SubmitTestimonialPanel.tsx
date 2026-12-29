"use client";

import { useState } from "react";
import { SubmitTestimonialForm } from "./SubmitTestimonialForm";
import { TestimonialSubmitButton, TestimonialThanks } from "./TestimonialParts";

/** The form as a page section: what the dialog does, without the dialog. */
export function SubmitTestimonialPanel() {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  return (
    <>
      {/* Mounted before the text arrives, so screen readers announce it. */}
      <div role="status">
        {submitted && (
          <>
            <h2 className="text-center text-xl font-semibold">Thank you - truly</h2>
            <TestimonialThanks />
          </>
        )}
      </div>
      {!submitted && (
        <>
          <SubmitTestimonialForm
            onSuccess={() => setSubmitted(true)}
            onStateChange={(s) => setSubmitting(s === "submitting")}
          />
          <TestimonialSubmitButton submitting={submitting} className="mt-6 w-full rounded-lg" />
        </>
      )}
    </>
  );
}
