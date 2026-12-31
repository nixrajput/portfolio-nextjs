"use client";

import { Briefcase } from "lucide-react";
import {
  createExperience,
  deleteExperience,
  reorderExperiences,
  updateExperience,
} from "@/app/admin/actions";
import { ExperienceCard } from "@/components/home/ExperienceCard";
import type { Experience } from "@/db/schema";
import type { Field } from "./fields";
import { ListPage } from "./ListPage";

const fields: Field[] = [
  {
    name: "role",
    label: "Role",
    type: "text",
    need: "Enter a role.",
    placeholder: "Software Engineer",
  },
  { name: "org", label: "Organisation", type: "text", need: "Enter an organisation." },
  {
    name: "period",
    label: "Period",
    type: "text",
    need: "Enter a period.",
    placeholder: "Jan 2022 - Present",
  },
  { name: "location", label: "Location", type: "text", placeholder: "Pune, India" },
  {
    name: "description",
    label: "Description",
    type: "area",
    rows: 5,
    lines: true,
    hint: "One point per line.",
  },
  { name: "isCurrent", label: "Current role", type: "check" },
];

export function ExperienceList({ rows, hidden }: { rows: Experience[]; hidden: boolean }) {
  return (
    <ListPage
      title="Experiences"
      text={'The section "Where I\'ve worked", as people see it.'}
      icon={Briefcase}
      one="experience"
      counted={["role", "roles"]}
      hidden={hidden}
      rows={rows}
      name="role"
      list="rail"
      card={(job, { hand }) => (
        <>
          <ExperienceCard job={job} />
          {hand}
        </>
      )}
      last={() => (
        <li className="tube" aria-hidden="true">
          <i />
        </li>
      )}
      fields={fields}
      actions={{
        create: createExperience,
        update: updateExperience,
        remove: deleteExperience,
        reorder: reorderExperiences,
      }}
    />
  );
}
