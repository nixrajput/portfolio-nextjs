import type { CSSProperties } from "react";
import { TextEffect } from "@/components/motion/TextEffect";
import { SkillCard } from "./SkillCard";
import "@/styles/skills.css";

export type SkillRow = {
  name: string;
  iconPath: string;
  category: string;
  order: number;
};

function groupByCategory(skills: SkillRow[]) {
  const map = new Map<string, SkillRow[]>();
  for (const s of [...skills].sort((a, b) => a.order - b.order)) {
    const list = map.get(s.category) ?? [];
    list.push(s);
    map.set(s.category, list);
  }
  return [...map.entries()];
}

export function Skills({ skills, n }: { skills: SkillRow[]; n?: string }) {
  const groups = groupByCategory(skills);

  return (
    <section id="skills">
      <div className="wrap">
        <header className="head rise">
          <p className="label">
            <span>
              <b>{n}</b>Skills
            </span>
            <i />
          </p>
          <h2>
            <TextEffect kind="wipe">Tools I work with</TextEffect>
          </h2>
        </header>

        {groups.length > 0 && (
          <div className="bento">
            {groups.map(([category, items]) => (
              <div
                key={category}
                className={items.length > 4 ? "tray rise many" : "tray rise"}
                style={{ "--n": items.length } as CSSProperties}
              >
                <h3>{category}</h3>
                <ul>
                  {items.map((s, i) => (
                    <li key={`${s.name}-${i}`} style={{ "--i": i } as CSSProperties}>
                      <SkillCard skill={s} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default Skills;
