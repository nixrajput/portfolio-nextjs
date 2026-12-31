"use client";

import { CircleAlert, CircleCheck, Pencil } from "lucide-react";
import { MESSAGES } from "@/lib/admin-error";
import type { DirtyForm } from "../useDirtyForm";

const clock = () =>
  `${new Date().toLocaleTimeString("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  })} IST`;

function words({ state, failure, what }: DirtyForm) {
  if (state === "saving") return "Saving";
  if (state === "saved") return `Saved at ${clock()}`;
  if (state !== "failed" || !failure) return "Unsaved changes";
  if (failure.kind === "invalid") return failure.message;
  if (failure.kind === "gone") return `${MESSAGES.gone} Your changes are still here.`;
  if (failure.kind === "offline") return "You are offline. Your changes are still here.";
  if (failure.kind === "signed-out") return "You are signed out. Your changes are still here.";
  return `We couldn't save ${what}. Your changes are still here.`;
}

/** Floats at the foot of the page, and only when something changed. */
export function SaveBar({ form }: { form: DirtyForm }) {
  const { state, save, discard, dirty } = form;
  if (state === "clean") return null;
  const Icon = state === "dirty" ? Pencil : state === "failed" ? CircleAlert : CircleCheck;
  return (
    <div className="savebar">
      <p className={`state is-${state}`} role="status">
        {state === "saving" ? null : <Icon className="i" aria-hidden />}
        <span>{words(form)}</span>
      </p>
      {dirty ? (
        <button type="button" className="btn secondary wet" onClick={discard}>
          Discard
        </button>
      ) : null}
      <button
        type="button"
        className="btn primary lit"
        aria-disabled={!dirty}
        onClick={() => dirty && void save()}
      >
        {state === "failed" ? "Try again" : "Save changes"}
      </button>
    </div>
  );
}
