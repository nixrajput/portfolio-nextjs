"use client";

import { CircleQuestionMark } from "lucide-react";
import { createFaq, deleteFaq, reorderFaqs, updateFaq } from "@/app/admin/actions";
import { FaqItem } from "@/components/sections/FaqItem";
import type { Faq } from "@/db/schema";
import type { Field } from "./fields";
import { ListPage } from "./ListPage";

const fields: Field[] = [
  { name: "question", label: "Question", type: "text", need: "Enter a question." },
  { name: "answer", label: "Answer", type: "area", rows: 5, need: "Enter an answer." },
];

export function FaqList({ rows, hidden }: { rows: Faq[]; hidden: boolean }) {
  return (
    <ListPage
      title="FAQs"
      text='The section "Frequently asked". Search engines and AI tools read it too.'
      icon={CircleQuestionMark}
      one="question"
      counted={["question", "questions"]}
      hidden={hidden}
      rows={rows}
      name="question"
      list="asks"
      item="ask-row"
      card={(faq, { hand }) => (
        <>
          <FaqItem faq={faq} />
          {hand}
        </>
      )}
      fields={fields}
      actions={{ create: createFaq, update: updateFaq, remove: deleteFaq, reorder: reorderFaqs }}
    />
  );
}
