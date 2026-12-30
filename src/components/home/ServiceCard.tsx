import { useId, type CSSProperties } from "react";
import ServiceDrawing from "@/components/art/ServiceDrawing";
import ServicesMotion from "./ServicesMotion";
import type { ServiceRow } from "./Services";
import "@/styles/services.css";

/** `k` is the place of the card: the drawings start one after the other. */
export function ServiceCard({ service, k = 0 }: { service: ServiceRow; k?: number }) {
  const id = useId();
  const short = service.shortDescription?.trim();
  const more = short && short !== service.description.trim() ? service.description : null;
  const style = { "--k": k } as CSSProperties;
  const face = (
    <>
      <h3>{service.title}</h3>
      <div className="first">
        <ServiceDrawing drawing={service.drawing} />
        <p>{short || service.description}</p>
      </div>
    </>
  );

  if (!more)
    return (
      <article className="svc rise" style={style}>
        {face}
      </article>
    );

  return (
    <ServicesMotion name={service.title} controls={id} style={style}>
      {face}
      <div className="flood">
        <div className="same" aria-hidden="true">
          {service.title}
        </div>
        <p className="tale" id={id}>
          {more}
        </p>
      </div>
    </ServicesMotion>
  );
}
