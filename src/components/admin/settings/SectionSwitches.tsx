"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  CircleAlert,
  CircleHelp,
  FolderGit2,
  HandCoins,
  Mail,
  MessageSquareQuote,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { setSectionVisibility } from "@/app/admin/actions";
import { SiteFrame } from "@/components/real/SiteFrame";
import { answerOf, type Failure } from "@/lib/admin-error";
import { askSignedOut } from "../kit/Ask";
import { say, toast } from "../kit/Toasts";
import { useQuick } from "../useQuick";
import "@/styles/admin-profile.css";

/** "add" is the way out when the section is on and has nothing to show. */
const SECTIONS = [
  { id: "about", label: "About", text: "Bio, portrait and GitHub numbers", icon: User },
  {
    id: "skills",
    label: "Skills",
    text: "Your tools",
    icon: Wrench,
    add: { href: "/admin/skills", text: "Add a skill" },
  },
  {
    id: "experience",
    label: "Experience",
    text: "Roles and work history",
    icon: Briefcase,
    add: { href: "/admin/experiences", text: "Add an experience" },
  },
  {
    id: "projects",
    label: "Projects",
    text: "Top picks and the list",
    icon: FolderGit2,
    add: { href: "/admin/projects", text: "Add or show a project" },
  },
  {
    id: "services",
    label: "Services",
    text: "What you offer",
    icon: Sparkles,
    add: { href: "/admin/services", text: "Add a service" },
  },
  {
    id: "testimonials",
    label: "Testimonials",
    text: "What people say about you",
    icon: MessageSquareQuote,
  },
  {
    id: "support",
    label: "Support",
    text: "Ways to support your work",
    icon: HandCoins,
    add: { href: "/admin/funding-links", text: "Add a funding link" },
  },
  {
    id: "faq",
    label: "FAQ",
    text: "Common questions",
    icon: CircleHelp,
    add: { href: "/admin/faqs", text: "Add a question" },
  },
  { id: "contact", label: "Contact", text: "How people reach you", icon: Mail },
];

const BACK = "The switch is back where it was.";
function sorry({ kind, message }: Failure): string {
  if (kind === "offline") return `You are offline. ${BACK}`;
  if (kind === "signed-out") return `You are signed out. ${BACK}`;
  return kind === "invalid" ? message : `We couldn't save this. ${BACK}`;
}

/** The switches of the home page, each saved at once, beside the page as it is now. */
export function SectionSwitches({
  saved,
  empty,
}: {
  /** profile.sectionVisibility: a section is visible unless its key is false. */
  saved: Record<string, boolean>;
  /** The sections that have nothing to show. */
  empty: string[];
}) {
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SECTIONS.map(({ id }) => [id, saved[id] !== false])),
  );
  const [busy, setBusy] = useState<string[]>([]);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [at, setAt] = useState("hero");
  const quick = useQuick();

  async function flip(id: string, label: string) {
    if (busy.includes(id)) return;
    const next = !on[id];
    const show = (value: boolean) => () => setOn((was) => ({ ...was, [id]: value }));
    const done = next ? "Section visible" : "Section hidden";
    show(next)();
    setAt(id);
    setBusy((was) => [...was, id]);
    setBad((was) => ({ ...was, [id]: "" }));
    const result = await answerOf(() => setSectionVisibility({ [id]: next }));
    setBusy((was) => was.filter((other) => other !== id));
    if (result.ok) {
      say(`${label} is ${next ? "visible" : "hidden"} now.`);
      // Its message stands at the top of the page, so it also shows after a step to another page.
      return toast(done, () =>
        quick({
          apply: show(!next),
          back: show(next),
          save: () => setSectionVisibility({ [id]: !next }),
          done: "",
          sorry: "We couldn't save this",
        }),
      );
    }
    show(!next)();
    if (result.kind === "signed-out") await askSignedOut();
    setBad((was) => ({ ...was, [id]: sorry(result) }));
  }

  const shown = SECTIONS.filter(({ id }) => on[id]).length;

  return (
    <>
      <p className="label">
        <span>
          <b>{shown}</b>sections visible, {SECTIONS.length - shown} hidden
        </span>
        <i />
      </p>
      <header className="top-line">
        <div>
          <h1>Settings</h1>
          <p>What your public site shows.</p>
        </div>
      </header>
      <div className="side-form">
        <section aria-labelledby="t-sections">
          <h2 id="t-sections">Sections of the home page</h2>
          <p className="soft lead">
            Each switch is saved at once. A hidden section does not load, and it leaves the menu
            too.
          </p>
          <ul className="switches">
            {SECTIONS.map(({ id, label, text, icon: Icon, add }) => {
              const saving = busy.includes(id);
              const word = on[id] ? "Visible" : "Hidden";
              return (
                <li
                  key={id}
                  className={on[id] ? undefined : "off"}
                  onPointerEnter={() => setAt(id)}
                  onFocus={() => setAt(id)}
                >
                  <Icon className="i" aria-hidden />
                  <div>
                    <b>{label}</b>
                    <p className="hint">{text}</p>
                  </div>
                  <button
                    type="button"
                    className="sw"
                    role="switch"
                    aria-checked={on[id]}
                    aria-busy={saving}
                    aria-label={`${label} section, ${word.toLowerCase()}`}
                    onClick={() => void flip(id, label)}
                  >
                    <span className="knob">
                      <i />
                    </span>
                    <span className="word">{saving ? "Saving" : word}</span>
                  </button>
                  {add && on[id] && empty.includes(id) ? (
                    <p className="hint more">
                      On, but not on your site yet. <Link href={add.href}>{add.text}</Link> first.
                    </p>
                  ) : null}
                  {bad[id] ? (
                    <p className="err more" role="alert">
                      <CircleAlert className="i" aria-hidden />
                      <span>{bad[id]}</span>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
        <aside className="pp stick" aria-labelledby="t-site">
          <h2 id="t-site">Your home page now</h2>
          <p>It moves to the section that you point at or change.</p>
          <SiteFrame title="Your home page, small" draft={{ visible: on, at }} />
        </aside>
      </div>
    </>
  );
}
