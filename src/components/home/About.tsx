import { Num } from "@/components/motion/Num";
import { TextEffect } from "@/components/motion/TextEffect";
import { splitWords, words } from "@/components/motion/words";
import { AboutMotion } from "./AboutMotion";
import { AvatarPortrait } from "./AvatarPortrait";
import "@/styles/about.css";

type Stat = number | null;

export type AboutProfile = {
  bio: string;
  /** null: the number is not known. It is left out, never shown as 0. */
  stats: { years: Stat; repos: Stat; stars: Stat; followers: Stat };
  name?: string;
  avatarUrl?: string;
};

export function About({ profile, n }: { profile: AboutProfile; n?: string }) {
  const { years, repos, stars, followers } = profile.stats;
  const stats = [
    { value: years, label: "Years of experience" },
    { value: repos, label: "Public repos" },
    { value: stars, label: "GitHub stars" },
    { value: followers, label: "GitHub followers" },
  ].filter((s): s is { value: number; label: string } => s.value !== null);
  const paragraphs = profile.bio
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean);
  // The words of the whole bio are numbered through, for the ink that follows the scroll.
  const firstWord = paragraphs.map((_, i) =>
    paragraphs.slice(0, i).reduce((sum, para) => sum + splitWords(para).length, 0),
  );

  return (
    <section id="about">
      <div className="wrap">
        <header className="head rise">
          <p className="label">
            <span>
              <b>{n}</b>About
            </span>
            <i />
          </p>
          <h2>
            <TextEffect kind="letters">A bit about me</TextEffect>
          </h2>
        </header>

        <AboutMotion>
          <div className="bio rise">
            {paragraphs.map((para, i) => (
              <p key={i}>{words(para, firstWord[i])}</p>
            ))}
          </div>
          {profile.avatarUrl && (
            <AvatarPortrait src={profile.avatarUrl} name={profile.name ?? "Nikhil Rajput"} />
          )}
        </AboutMotion>

        {stats.length > 0 && (
          <dl className="stats rise">
            {stats.map(({ value, label }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <Num value={value >= 100 ? `${value}+` : value} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

export default About;
