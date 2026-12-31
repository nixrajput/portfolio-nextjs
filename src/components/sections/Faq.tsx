import { ChevronDown } from "lucide-react";
import { FaqJsonLd } from "@/lib/seo/jsonld";
import type { FaqRow } from "@/lib/queries";
import "@/styles/faq.css";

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
            <details key={faq.id} className="ask">
              <summary>
                <span>{faq.question}</span>
                <i className="ask-drop" aria-hidden="true">
                  <ChevronDown className="i" />
                </i>
              </summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Faq;
