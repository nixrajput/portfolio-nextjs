import { TextEffect } from "@/components/motion/TextEffect";
import { FundingCard } from "./FundingCard";
import type { FundingRow } from "@/lib/queries";

export function Support({ funding }: { funding: FundingRow[] }) {
  const sorted = [...funding].sort((a, b) => a.order - b.order);
  const primary = sorted.find((f) => f.primary) ?? sorted[0];

  if (!primary) return null;

  return (
    <section id="support" className="mid-sec">
      <div className="wrap">
        <header className="head mid rise">
          <p className="label">
            <span>Support</span>
          </p>
          <h2>
            <TextEffect kind="letters">Support my open-source work</TextEffect>
          </h2>
        </header>
        <p className="rise">
          <TextEffect kind="flow">
            Most of what I build is free and open source. If it helps you, supporting its continued
            development is genuinely appreciated.
          </TextEffect>
        </p>
        {/* The first vessel stands out and is filled higher (styles/art.css). */}
        <div className="vessels rise">
          {[primary, ...sorted.filter((f) => f !== primary)].map((link, i) => (
            <FundingCard key={i} link={link} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default Support;
