"use client";

import { useRef } from "react";
import { Plus, Wrench } from "lucide-react";
import { createSkill, deleteSkill, reorderSkills, updateSkill } from "@/app/admin/actions";
import { SkillCard } from "@/components/home/SkillCard";
import type { Skill } from "@/db/schema";
import type { Field } from "./fields";
import { ListPage, type Tools } from "./ListPage";

const fieldsWith = (categories: string[]): Field[] => [
  { name: "name", label: "Name", type: "text", need: "Enter a name.", placeholder: "React.js" },
  {
    name: "category",
    label: "Category",
    type: "text",
    need: "Enter a category.",
    placeholder: "Frontend Development",
    list: categories,
  },
  {
    name: "iconPath",
    label: "Icon",
    type: "icon",
    need: "Add an icon.",
    show: ({ name, iconPath }) => (
      <SkillCard skill={{ name: String(name), iconPath: String(iconPath) }} />
    ),
  },
  {
    name: "level",
    label: "Level",
    type: "select",
    options: [
      ["", "No level"],
      ["Expert", "Expert"],
      ["Intermediate", "Intermediate"],
      ["Beginner", "Beginner"],
    ],
  },
];

/**
 * The drop is the button: a click opens the dialog, and a mouse drags it. A finger scrolls the
 * page. The field "Order" in the dialog moves a skill without a mouse.
 */
function SkillDrop({
  skill,
  edit,
  order,
}: { skill: Skill } & Pick<Tools<Skill>, "edit" | "order">) {
  const down = useRef({ x: 0, y: 0 });
  const { onPointerDown } = order.handProps(skill.id);
  return (
    <button
      type="button"
      data-edit
      aria-label={`Edit ${skill.name}`}
      onPointerDown={(e) => {
        down.current = { x: e.clientX, y: e.clientY };
        if (e.pointerType === "mouse") onPointerDown(e);
      }}
      onClick={(e) => {
        const { x, y } = down.current;
        // The click at the end of a drag. A key has no place (detail 0).
        if (e.detail && Math.hypot(e.clientX - x, e.clientY - y) >= 6) return;
        edit();
      }}
    >
      <SkillCard skill={skill} />
    </button>
  );
}

export function SkillList({ rows, hidden }: { rows: Skill[]; hidden: boolean }) {
  return (
    <ListPage
      title="Skills"
      text='The section "Tools I work with". Choose a skill to change it, drag it to move it.'
      icon={Wrench}
      one="skill"
      counted={["skill", "skills"]}
      hidden={hidden}
      rows={rows}
      name="name"
      list=""
      groupBy={(skill) => skill.category}
      card={(skill, { edit, order }) => <SkillDrop skill={skill} edit={edit} order={order} />}
      last={(add, category) => (
        <li>
          <button
            type="button"
            className="add-drop"
            aria-label={`Add a skill to ${category}`}
            onClick={() => add({ category })}
          >
            <span className="skill">
              <span className="dew">
                <Plus className="i" aria-hidden />
              </span>
              <span>Add</span>
            </span>
          </button>
        </li>
      )}
      fields={fieldsWith([...new Set(rows.map((skill) => skill.category))])}
      actions={{
        create: createSkill,
        update: updateSkill,
        remove: deleteSkill,
        reorder: reorderSkills,
      }}
    />
  );
}
