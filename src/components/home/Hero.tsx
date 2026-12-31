import "@/styles/hero.css";
import { Fragment, type CSSProperties } from "react";
import { ArrowRight, Heart } from "lucide-react";
import { HeroMotion } from "./HeroMotion";

// The loop of the roles moves by half its width, so it needs two halves that fill any screen.
const COPIES = [0, 1, 2, 3];

/** The first screen: the name in two lines, the roles and two buttons. */
export function Hero({
  name,
  roles,
  line,
  sponsorUrl,
  work,
}: {
  name: string;
  roles: string[];
  line: string | null;
  sponsorUrl?: string;
  work: boolean;
}) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop()! : "";
  const first = words.join(" ");
  // The type size fits 6 letters a line. A longer name gets smaller type.
  const long = Math.max(first.length, last.length);

  return (
    <HeroMotion>
      <div className="wrap hero-in">
        {line && (
          <p className="chip">
            <i aria-hidden="true" />
            {line}
          </p>
        )}
        <h1
          className={long > 6 ? "long" : undefined}
          style={long > 6 ? ({ "--long": long } as CSSProperties) : undefined}
        >
          <span className="mask">
            <span>{first}</span>
          </span>{" "}
          {last && (
            <span className="mask">
              <span className="hollow">{last}</span>
            </span>
          )}
        </h1>
        <hr />
        {roles.length > 0 && (
          <div className="roles" data-testid="hero-marquee">
            <span className="track">
              {COPIES.map((copy) => (
                <span key={copy} aria-hidden={copy ? true : undefined}>
                  {roles.map((role, i) => (
                    <Fragment key={i}>
                      <span>{role}</span>
                      <i aria-hidden="true">✦</i>
                    </Fragment>
                  ))}
                </span>
              ))}
            </span>
          </div>
        )}
        {(work || sponsorUrl) && (
          <div className="cta">
            {work && (
              <a className="btn lit primary lg" href="#projects">
                View work <ArrowRight className="i" aria-hidden="true" />
              </a>
            )}
            {sponsorUrl && (
              <a
                className="btn wet secondary lg"
                href={sponsorUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Heart className="i" aria-hidden="true" />
                Sponsor
              </a>
            )}
          </div>
        )}
      </div>
    </HeroMotion>
  );
}

export default Hero;
