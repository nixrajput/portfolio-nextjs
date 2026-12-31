import { Check, Clock, Copy, Lock, Star, Trash2, X } from "lucide-react";
import { RealSize } from "@/components/real/RealSize";
import { Voice } from "@/components/testimonials/Voice";
import type { ShownWord, WordActs } from "./useWords";

const SITES = {
  linkedin: "LinkedIn",
  github: "GitHub",
  x: "X",
  instagram: "Instagram",
  website: "Website",
} as const;

/** A testimonial as it looks on the site, what only the admin may know, and what to do with it. */
export function ReadCard({ word, acts }: { word: ShownWord; acts: WordActs }) {
  const { status, featured, twice, email, sent, leaving, voice } = word;
  const { name, relationship, content } = voice;
  // The sender typed these, so only a web address becomes a link.
  const links = voice.links.filter(({ url }) => /^https?:\/\//i.test(url));
  return (
    <li className="read" aria-busy={leaving}>
      {/* The picture of the card is inert, so a screen reader gets the words here. */}
      <p className="vh">{`${name}, ${relationship}: ${content}`}</p>
      <RealSize>
        <div className="voices">
          <div className="talk">
            <Voice voice={voice} />
          </div>
        </div>
      </RealSize>
      {links.length > 0 ? (
        <div className="facts">
          {links.map(({ kind, url }) => (
            <a
              key={kind}
              className="link wet"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${SITES[kind]}: ${name}`}
            >
              {SITES[kind]}
            </a>
          ))}
        </div>
      ) : null}
      <div className="facts">
        {featured ? (
          <span className="tag">
            <Star className="i" aria-hidden />
            Shown first
          </span>
        ) : null}
        {twice ? (
          <span className="tag warn">
            <Copy className="i" aria-hidden />
            Maybe sent twice
          </span>
        ) : null}
        {email ? (
          <span>
            <Lock className="i" aria-hidden />
            <span>{`${email}, only you see this`}</span>
          </span>
        ) : null}
        <span>
          <Clock className="i" aria-hidden />
          <span>{`Sent ${sent}`}</span>
        </span>
      </div>
      <div className="does">
        {status !== "approved" ? (
          <button
            type="button"
            className="btn primary lit"
            aria-label={`Approve: ${name}`}
            disabled={leaving}
            onClick={() => acts.approve(word)}
          >
            <Check className="i" aria-hidden />
            Approve
          </button>
        ) : null}
        {status !== "rejected" ? (
          <button
            type="button"
            className="btn secondary wet"
            aria-label={`${status === "approved" ? "Take off the site" : "Reject"}: ${name}`}
            disabled={leaving}
            onClick={() => acts.reject(word)}
          >
            <X className="i" aria-hidden />
            {status === "approved" ? "Take off the site" : "Reject"}
          </button>
        ) : null}
        <span className="end">
          {status === "approved" ? (
            <button
              type="button"
              className="link wet"
              aria-label={`${featured ? "Do not show first" : "Show first"}: ${name}`}
              disabled={leaving}
              onClick={() => acts.first(word)}
            >
              <Star className="i" aria-hidden />
              {featured ? "Do not show first" : "Show first"}
            </button>
          ) : null}
          <button
            type="button"
            className="link wet"
            aria-label={`Delete: ${name}`}
            disabled={leaving}
            onClick={() => void acts.remove(word)}
          >
            <Trash2 className="i" aria-hidden />
            Delete
          </button>
        </span>
      </div>
    </li>
  );
}
