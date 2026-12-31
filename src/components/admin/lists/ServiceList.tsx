"use client";

import { Sparkles } from "lucide-react";
import { createService, deleteService, reorderServices, updateService } from "@/app/admin/actions";
import ArtMotion from "@/components/art/ArtMotion";
import ServiceDrawing from "@/components/art/ServiceDrawing";
import { ServiceCard } from "@/components/home/ServiceCard";
import type { Service } from "@/db/schema";
import { useMounted } from "@/hooks/useMounted";
import type { Field } from "./fields";
import { ListPage } from "./ListPage";

const fields: Field[] = [
  {
    name: "title",
    label: "Title",
    type: "text",
    need: "Enter a title.",
    placeholder: "Web Development",
  },
  {
    name: "shortDescription",
    label: "Short description",
    type: "text",
    hint: "Shown on the card.",
  },
  {
    name: "description",
    label: "Full description",
    type: "area",
    rows: 5,
    need: "Enter a description.",
  },
  {
    name: "drawing",
    label: "Living drawing",
    type: "draw",
    drawings: [
      ["mobile", "Phones"],
      ["web", "Web page"],
      ["backend", "Servers"],
      ["strategy", "Path and goal"],
      ["devops", "Endless loop"],
      ["database", "Database"],
    ],
    draw: (drawing) => <ServiceDrawing drawing={drawing} />,
  },
];

export function ServiceList({ rows, hidden }: { rows: Service[]; hidden: boolean }) {
  // The server sends a card open. Made anew in the browser, it starts folded, as after a click
  // on "Services" in the menu.
  const mounted = useMounted();
  return (
    <ArtMotion>
      <ListPage
        title="Services"
        text='The section "What I do". Choose the drop in the corner of a card to read its full text.'
        icon={Sparkles}
        one="service"
        counted={["service", "services"]}
        hidden={hidden}
        rows={rows}
        name="title"
        list="svc-grid under"
        card={(service, { hand, k }) => (
          <>
            <ServiceCard key={String(mounted)} service={service} k={k} />
            {hand}
          </>
        )}
        fields={fields}
        actions={{
          create: createService,
          update: updateService,
          remove: deleteService,
          reorder: reorderServices,
        }}
      />
    </ArtMotion>
  );
}
