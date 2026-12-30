import { MapPin } from "lucide-react";
import type { ExperienceRow } from "@/lib/queries";
import "@/styles/experience.css";

/** One job on its bead. It stands in a ".rail". */
export function ExperienceCard({ job }: { job: ExperienceRow }) {
  const bullets = job.description.filter((line) => line.trim());

  return (
    <div className="job">
      <i className="bead" aria-hidden="true" />
      <p className="when">{job.period}</p>
      <h3>{job.role}</h3>
      <p className="org">
        <span>{job.org}</span>
        {job.location && (
          <span>
            <MapPin aria-hidden />
            {job.location}
          </span>
        )}
      </p>
      {bullets.length > 0 && (
        <ul>
          {bullets.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
