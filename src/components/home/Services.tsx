import ArtMotion from "@/components/art/ArtMotion";
import { TextEffect } from "@/components/motion/TextEffect";
import { ServiceCard } from "./ServiceCard";
import type { Service } from "@/db/schema";

export type ServiceRow = Service;

export function Services({ services, n }: { services: ServiceRow[]; n?: string }) {
  const sorted = [...services].sort((a, b) => a.order - b.order);

  return (
    <section id="services">
      <div className="wrap">
        <header className="head rise">
          <p className="label">
            <span>
              <b>{n}</b>Services
            </span>
            <i />
          </p>
          <h2>
            <TextEffect kind="letters">What I do</TextEffect>
          </h2>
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
