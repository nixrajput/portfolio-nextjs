"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, MessageSquareQuote } from "lucide-react";
import { pill } from "@/lib/liquid/pill";
import type { Word } from "@/lib/testimonials/words";
import { EmptyState } from "../kit/EmptyState";
import { AllDone } from "./AllDone";
import { ReadCard } from "./ReadCard";
import { useWords } from "./useWords";
import "@/styles/admin-words.css";

const LISTS = [
  { status: "pending", label: "Waiting" },
  { status: "approved", label: "Published" },
  { status: "rejected", label: "Rejected" },
] as const;

const PreviewForm = () => (
  <a className="btn secondary wet" href="/testimonials/new" target="_blank" rel="noopener">
    <Eye className="i" aria-hidden />
    Preview the form
  </a>
);

/** The page "Testimonials": three lists, and one of them is shown. */
export function Words({ words: from }: { words: Word[] }) {
  const { words, acts } = useWords(from);
  const [chosen, setChosen] = useState<Word["status"]>("pending");
  const shown = words.filter((word) => word.status === chosen);
  const counts = LISTS.map(({ status }) => words.filter((word) => word.status === status).length);

  const box = useRef<HTMLDivElement>(null);
  const marker = useRef<ReturnType<typeof pill>>(undefined);
  // The pill holds a copy of the options, so new counts need a new one.
  const options = counts.join();
  useEffect(() => {
    const el = box.current!;
    const made = pill(el, () => el.querySelector(":scope > .opt[aria-pressed=true]"), {
      pull: 1.4,
      dive: true,
    });
    marker.current = made;
    made.go(true);
    return made.off;
  }, [options]);
  useEffect(() => marker.current?.go(), [chosen]);

  return (
    <>
      <p className="label">
        <span>
          <b>{counts[0]}</b>
          {`waiting, ${counts[1]} published`}
        </span>
        <i />
      </p>
      <header className="top-line">
        <div>
          <h1 tabIndex={-1}>Testimonials</h1>
          <p>You read each one first. The card looks as it will look on your site.</p>
        </div>
        <PreviewForm />
      </header>
      <div ref={box} className="choices lists" role="group" aria-label="Show">
        {LISTS.map(({ status, label }, i) => (
          <button
            key={status}
            type="button"
            className="opt"
            aria-pressed={chosen === status}
            onClick={() => setChosen(status)}
          >
            {label}
            <small>{counts[i]}</small>
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul className="reads">
          {shown.map((word) => (
            <ReadCard key={word.id} word={word} acts={acts} />
          ))}
        </ul>
      ) : chosen === "pending" ? (
        <AllDone text="New testimonials from the form appear here." />
      ) : chosen === "approved" ? (
        <EmptyState
          icon={MessageSquareQuote}
          title="No testimonial on your site yet"
          text="Approve one, and it appears there."
        />
      ) : (
        <EmptyState
          icon={MessageSquareQuote}
          title="No rejected testimonials"
          text="You can approve a rejected one later."
        />
      )}
    </>
  );
}
