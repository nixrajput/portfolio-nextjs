import ArtMotion from "@/components/art/ArtMotion";
import { ServiceCard } from "./ServiceCard";
import type { Service } from "@/db/schema";

export type ServiceRow = Service;

export function Services({ services }: { services: ServiceRow[] }) {
  const sorted = [...services].sort((a, b) => a.order - b.order);

  return (
    <section id="services">
      <div className="wrap">
        <header className="head rise">
          <p className="label">
            <span>
              <b>06</b>Services
            </span>
            <i />
          </p>
          <h2>What I do</h2>
        </header>

        {sorted.length === 0 ? (
          <p className="rise">No services listed yet.</p>
        ) : (
          <ArtMotion>
            <div className="svc-grid">
              {sorted.map((s, i) => (
                <ServiceCard key={s.id} service={s} k={i} />
              ))}
            </div>
          </ArtMotion>
        )}
      </div>
    </section>
  );
}

export default Services;
