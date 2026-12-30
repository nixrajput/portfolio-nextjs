import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { Faq } from "../Faq";

const faqs = [
  { id: 1, question: "Who is Nikhil Rajput?", answer: "An engineer from India.", order: 0 },
  {
    id: 2,
    question: "How can I contact Nikhil?",
    answer: 'Read <a href="https://example.test">this</a> at github.com/nixrajput.',
    order: 1,
  },
];

const data = (container: HTMLElement) =>
  container.querySelector('script[type="application/ld+json"]')?.textContent;

describe("Faq", () => {
  it("opens without JavaScript: each question is a closed details with its answer in it", () => {
    const box = document.createElement("div");
    box.innerHTML = renderToStaticMarkup(<Faq faqs={faqs} />);
    const all = [...box.querySelectorAll("details")];
    expect(all.map((d) => d.querySelector("summary")?.textContent)).toEqual(
      faqs.map((f) => f.question),
    );
    expect(all.map((d) => d.querySelector("p")?.textContent)).toEqual(faqs.map((f) => f.answer));
    expect(all.some((d) => d.open)).toBe(false);
    expect(box.querySelector("button")).toBeNull();
  });

  it("shows the heading, and a link in an answer as text", () => {
    const { container } = render(<Faq faqs={faqs} />);
    expect(container.querySelector("section#faq")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Frequently asked");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("gives the questions to search engines", () => {
    const { container } = render(<Faq faqs={faqs} />);
    expect(JSON.parse(data(container)!).mainEntity).toHaveLength(2);
  });

  it("is no section and no data without a question", () => {
    expect(renderToStaticMarkup(<Faq faqs={[]} />)).toBe("");
  });
});
