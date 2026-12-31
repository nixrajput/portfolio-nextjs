"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Word } from "@/lib/testimonials/words";
import { pluralize } from "@/utils/plural";
import { AllDone } from "../testimonials/AllDone";
import { ReadCard } from "../testimonials/ReadCard";
import { useWords } from "../testimonials/useWords";
import "@/styles/admin-words.css";

/** What needs the owner: the first testimonial that waits, beside "children", or null for none. */
export function Needs({ words: from, children }: { words: Word[]; children: ReactNode | null }) {
  const { words, acts } = useWords(from);
  const waiting = words.filter((word) => word.status === "pending");
  const n = waiting.length;
  if (!n && !children)
    return <AllDone text="New testimonials and projects without a picture appear here." />;
  return (
    <div className="two-col">
      {n ? (
        <section aria-labelledby="d-words">
          <div className="head-line">
            <h2 id="d-words">{`${pluralize(n, "testimonial")} ${n === 1 ? "waits" : "wait"} for you`}</h2>
            <Link className="link wet" href="/admin/testimonials">
              {n === 1 ? "Read it" : `Read all ${n}`}
              <ArrowRight className="i" aria-hidden />
            </Link>
          </div>
          <ul className="reads">
            <ReadCard key={waiting[0]!.id} word={waiting[0]!} acts={acts} />
          </ul>
        </section>
      ) : null}
      {children}
    </div>
  );
}
