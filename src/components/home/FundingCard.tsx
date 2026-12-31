import { ArrowUpRight } from "lucide-react";
import FundingDrawing from "@/components/art/FundingDrawing";
import type { FundingRow } from "@/lib/queries";
import "@/styles/support.css";

export function FundingCard({ link }: { link: FundingRow }) {
  return (
    <a className="vessel" href={link.url} target="_blank" rel="noopener noreferrer">
      <FundingDrawing drawing={link.drawing} />
      <span>
        {link.label}
        {!link.primary && <ArrowUpRight className="i" aria-hidden />}
      </span>
    </a>
  );
}
