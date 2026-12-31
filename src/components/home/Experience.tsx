import { TextEffect } from "@/components/motion/TextEffect";
import type { ExperienceRow } from "@/lib/queries";
import { ExperienceCard } from "./ExperienceCard";
import { ExperienceMotion } from "./ExperienceMotion";
import "@/styles/experience.css";

export function Experience({ experiences, n }: { experiences: ExperienceRow[]; n?: string }) {
  const sorted = [...experiences].sort((a, b) => a.order - b.order);

  return (
    <section id="experience">
      <div className="wrap work">
        <div className="work-head">
          <header className="head rise">
            <p className="label">
              <span>
                <b>{n}</b>Experience
              </span>
              <i />
            </p>
            <h2>
              <TextEffect kind="level">Where I&apos;ve worked</TextEffect>
            </h2>
          </header>
          <p className="soft rise">
            <TextEffect kind="flow">
              A track record of shipping across startups and open source - each role a step in
              building faster, more reliable products.
            </TextEffect>
          </p>
        </div>

        {sorted.length > 0 && (
          <ExperienceMotion>
            {sorted.map((job) => (
              <li key={job.id}>
                <ExperienceCard job={job} />
              </li>
            ))}
          </ExperienceMotion>
        )}
      </div>
    </section>
  );
}

export default Experience;
