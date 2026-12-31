"use client";

import { HandCoins, Plus } from "lucide-react";
import {
  createFundingLink,
  deleteFundingLink,
  reorderFundingLinks,
  updateFundingLink,
} from "@/app/admin/actions";
import FundingDrawing from "@/components/art/FundingDrawing";
import { FundingCard } from "@/components/home/FundingCard";
import type { FundingLink } from "@/db/schema";
import type { Field } from "./fields";
import { ListPage } from "./ListPage";

const fields: Field[] = [
  {
    name: "label",
    label: "Label",
    type: "text",
    need: "Enter a label.",
    placeholder: "Buy me a coffee",
  },
  {
    name: "url",
    label: "Link",
    type: "url",
    need: "Enter a full link like https://ko-fi.com/nixrajput.",
  },
  {
    name: "drawing",
    label: "Drawing",
    type: "draw",
    drawings: [
      ["heart", "Heart"],
      ["cup", "Cup"],
      ["mug", "Mug to go"],
    ],
    draw: (drawing) => <FundingDrawing drawing={drawing} />,
  },
  {
    name: "primary",
    label: "Main link",
    type: "check",
    hint: "Only one link is the main link. It stands first on your site.",
  },
];

export function FundingList({ rows, hidden }: { rows: FundingLink[]; hidden: boolean }) {
  return (
    <ListPage
      title="Funding links"
      text='The section "Support". The main link stands first in the hero too.'
      icon={HandCoins}
      one="funding link"
      counted={["link", "links"]}
      hidden={hidden}
      rows={rows}
      name="label"
      list="vessels under"
      card={(link, { hand }) => (
        <>
          <div inert>
            {/* The first vessel of its row stands out (styles/support.css). Only the main one may. */}
            {link.primary ? null : <i hidden />}
            <FundingCard link={link} />
          </div>
          {hand}
        </>
      )}
      last={(add) => (
        <li className="plus-tile">
          <button type="button" className="add-tile" onClick={() => add()}>
            <Plus className="i" aria-hidden />
            Add funding link
          </button>
        </li>
      )}
      fields={fields}
      actions={{
        create: createFundingLink,
        update: updateFundingLink,
        remove: deleteFundingLink,
        reorder: reorderFundingLinks,
      }}
    />
  );
}
