import { ChevronDown } from "lucide-react";
import "@/styles/faq.css";

/** One question. It stands in an ".asks". */
export function FaqItem({ faq }: { faq: { question: string; answer: string } }) {
  return (
    <details className="ask">
      <summary>
        <span>{faq.question}</span>
        <i className="ask-drop" aria-hidden="true">
          <ChevronDown className="i" />
        </i>
      </summary>
      <p>{faq.answer}</p>
    </details>
  );
}
