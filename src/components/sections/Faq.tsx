import { FaqJsonLd } from "@/lib/seo/jsonld";
import type { FaqRow } from "@/lib/queries";
import { FaqItem } from "./FaqItem";

export function Faq({ faqs, n }: { faqs: FaqRow[]; n?: string }) {
  if (faqs.length === 0) return null;
  return (
    <section id="faq">
      <FaqJsonLd faqs={faqs} />
      <div className="wrap">
        <header className="head rise">
          <p className="label">
            <span>
              <b>{n}</b>FAQ
            </span>
            <i />
          </p>
          <h2>Frequently asked</h2>
        </header>
        <div className="asks rise">
          {faqs.map((faq) => (
            <FaqItem key={faq.id} faq={faq} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default Faq;
