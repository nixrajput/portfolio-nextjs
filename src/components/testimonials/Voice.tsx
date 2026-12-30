import { Fragment, type CSSProperties } from "react";
import { Globe, User } from "lucide-react";
import { GithubIcon, InstagramIcon, LinkedinIcon } from "@/components/brand/BrandIcons";
import { XIcon } from "@/components/brand/XIcon";
import { initialsFromName } from "@/utils/initials";
import "@/styles/voices.css";

const LINKS = {
  linkedin: ["LinkedIn", LinkedinIcon],
  github: ["GitHub", GithubIcon],
  x: ["X", XIcon],
  instagram: ["Instagram", InstagramIcon],
  website: ["Website", Globe],
} as const;

export type VoiceView = {
  name: string;
  relationship: string;
  content: string;
  imageUrl: string | null;
  links: { kind: keyof typeof LINKS; url: string }[];
};

// Not \s: a non-breaking space holds its two sides together.
const BETWEEN = /([ \t\r\n]+)/;

/** How long a testimonial stays before the next one comes, in seconds. */
export const readingTime = (text: string): number =>
  2 + 0.26 * text.split(BETWEEN).filter((part, i) => i % 2 === 0 && part).length;

/**
 * One testimonial: the portrait, the words, who said them and their links. It needs nothing around
 * it. Each word is its own span with --i, so that the home page can ink the words in.
 */
export function Voice({ voice }: { voice: VoiceView }) {
  const initials = initialsFromName(voice.name);
  return (
    <figure className="voice">
      <span className="who-drop" aria-hidden="true">
        <i />
        <i />
        {voice.imageUrl ? (
          // Stored at 256px already, and the form shows a blob: address here.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={voice.imageUrl} alt="" width={220} height={220} loading="lazy" />
        ) : (
          <b>{initials || <User />}</b>
        )}
      </span>
      <div>
        <blockquote>
          {voice.content
            .replace(/\r\n?/g, "\n")
            .trim()
            .split(BETWEEN)
            .map((part, i) =>
              i % 2 ? (
                <Fragment key={i}>{part}</Fragment>
              ) : (
                <span key={i} className="w" style={{ "--i": i / 2 } as CSSProperties}>
                  {part}
                </span>
              ),
            )}
        </blockquote>
        <figcaption>
          <span>
            <strong>{voice.name}</strong>
            <small>{voice.relationship}</small>
          </span>
          {voice.links.length > 0 && (
            <span className="ql">
              {voice.links.map(({ kind, url }) => {
                const [label, Icon] = LINKS[kind];
                return (
                  <a
                    key={kind}
                    className="wet"
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${label}: ${voice.name}`}
                  >
                    <Icon aria-hidden="true" />
                  </a>
                );
              })}
            </span>
          )}
        </figcaption>
      </div>
    </figure>
  );
}
