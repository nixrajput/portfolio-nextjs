"use client";

import { useRef, useState, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { updateProfile } from "@/app/admin/actions";
import { SiteFrame } from "@/components/real/SiteFrame";
import type { ActionResult } from "@/lib/admin-error";
import { BIO_MAX, LINE_MAX, ROLES_MAX } from "@/lib/limits";
import type { PreviewDraft } from "@/lib/preview";
import { SaveBar } from "../kit/SaveBar";
import { onlyChanged } from "../serialize";
import { useDirtyForm } from "../useDirtyForm";
import { PortraitField } from "./PortraitField";
import "@/styles/admin-profile.css";

/** The fields as they are typed. A role stands on its own line. */
export type ProfileText = {
  name: string;
  bio: string;
  roles: string;
  heroTagline: string;
  resumeUrl: string;
};
type Name = keyof ProfileText;
const NAMES: Name[] = ["name", "bio", "roles", "heroTagline", "resumeUrl"];

const read = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<Name, string>;

const rolesOf = (text: string) =>
  text
    .split(/[\n,]/)
    .map((role) => role.trim())
    .filter(Boolean);

const inputOf = (text: ProfileText) => ({
  name: text.name.trim(),
  bio: text.bio.trim(),
  roles: rolesOf(text.roles),
  heroTagline: text.heroTagline.trim() || null,
  resumeUrl: text.resumeUrl.trim() || null,
});

function tooLong(text: string, limit: number): string {
  const over = text.length - limit;
  return over > 0 ? `Shorten it by ${over} ${over === 1 ? "character" : "characters"}.` : "";
}

/** What is wrong with a field, or nothing. The server has the same limits (lib/schemas.ts). */
function problem(name: Name, value: string): string {
  const text = value.trim();
  switch (name) {
    case "name":
      return text ? tooLong(text, LINE_MAX) : "Enter your name.";
    case "bio":
      return text ? tooLong(text, BIO_MAX) : "Enter a bio.";
    case "roles": {
      const roles = rolesOf(text);
      if (roles.length > ROLES_MAX) return `Use up to ${ROLES_MAX} roles.`;
      return roles.some((role) => role.length > LINE_MAX)
        ? `Use up to ${LINE_MAX} characters for each role.`
        : "";
    }
    case "heroTagline":
      return tooLong(text, LINE_MAX);
    case "resumeUrl":
      return !text || /^https?:\/\/[^\s.]+\.\S+$/.test(text)
        ? ""
        : "Enter a full link like https://example.com/resume.pdf.";
  }
}

export function ProfileForm({
  saved,
  avatarUrl,
}: {
  saved: ProfileText;
  avatarUrl: string | null;
}) {
  // What the server holds. "Discard" goes back to it, because it is the default of the fields.
  const [base, setBase] = useState(saved);
  const [now, setNow] = useState(saved);
  const [avatar, setAvatar] = useState(avatarUrl);
  const [wrong, setWrong] = useState<Partial<ProfileText>>({});
  const [at, setAt] = useState("hero");
  const box = useRef<HTMLDivElement>(null);

  async function save(): Promise<ActionResult> {
    const found = Object.fromEntries(NAMES.map((name) => [name, problem(name, now[name])]));
    setWrong(found);
    const first = NAMES.find((name) => found[name]);
    if (first) {
      box.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return { ok: false, kind: "invalid", message: found[first]! };
    }
    // Never the portrait: PortraitField alone writes it, so this save cannot put an old one back.
    // Nor the switches of the sections, which another tab may have changed.
    const result = await updateProfile(onlyChanged(inputOf(now), inputOf(base)));
    if (result.ok) setBase(now);
    return result;
  }

  const { attach, ...form } = useDirtyForm({
    what: "your profile",
    save,
    discard() {
      setNow(base);
      setWrong({});
    },
  });

  const field = (name: Name, hint?: string) => ({
    id: `f-${name}`,
    name,
    className: "in",
    // Not "value": useDirtyForm hears the key first and draws the form again, and React would then
    // put the old text back before onChange.
    defaultValue: base[name],
    "aria-invalid": wrong[name] ? true : undefined,
    "aria-describedby": `${hint ? `h-${name} ` : ""}e-${name}`,
    onFocus: () => setAt(name === "bio" ? "about" : "hero"),
    onBlur: () => setWrong((was) => ({ ...was, [name]: problem(name, now[name]) })),
    onChange: (e: { currentTarget: { form: HTMLFormElement | null } }) => {
      const typed = read(e.currentTarget.form!);
      setNow(typed);
      setWrong((was) => (was[name] ? { ...was, [name]: problem(name, typed[name]) } : was));
    },
  });
  const row = (name: Name, label: string, input: ReactNode, hint?: string, optional?: boolean) => (
    <div className={wrong[name] ? "field bad" : "field"}>
      <span className="name-row">
        <label htmlFor={`f-${name}`}>{label}</label>
        {optional ? <em>Optional</em> : null}
      </span>
      {input}
      {hint ? (
        <p className="hint" id={`h-${name}`}>
          {hint}
        </p>
      ) : null}
      {/* Always there, so that a screen reader hears its text come. */}
      <p className="err" id={`e-${name}`} role="alert">
        {wrong[name] ? (
          <>
            <CircleAlert className="i" aria-hidden />
            <span>{wrong[name]}</span>
          </>
        ) : null}
      </p>
    </div>
  );

  // Cut to the limits: one field over them would stop the whole preview.
  const line = (text: string) => text.trim().slice(0, LINE_MAX);
  const draft: PreviewDraft = {
    visible: { about: true, contact: true },
    profile: {
      name: line(now.name) || "Your name",
      heroTagline: line(now.heroTagline),
      roles: rolesOf(now.roles).slice(0, ROLES_MAX).map(line),
      bio: now.bio.slice(0, BIO_MAX),
      avatarUrl: avatar,
    },
    at,
  };

  const bioHint = "An empty line starts a new paragraph.";
  const rolesHint = "The moving line in the first section. One per line.";
  const lineHint = "Empty: the line does not show.";

  return (
    <div className="side-form" ref={box}>
      <form ref={attach} noValidate>
        <div className="set">
          {row("name", "Name", <input {...field("name")} autoComplete="off" />)}
          {row("bio", "Bio", <textarea {...field("bio", bioHint)} rows={9} />, bioHint)}
          {row("roles", "Roles", <textarea {...field("roles", rolesHint)} rows={3} />, rolesHint)}
        </div>
        <div className="set">
          {row(
            "heroTagline",
            "Line above your name",
            <input {...field("heroTagline", lineHint)} placeholder="AI-native engineering" />,
            lineHint,
            true,
          )}
          {row(
            "resumeUrl",
            "Link to your resume",
            <input {...field("resumeUrl")} type="url" inputMode="url" placeholder="https://" />,
            undefined,
            true,
          )}
        </div>
      </form>
      <div className="stick">
        <section className="pp" aria-labelledby="t-site">
          <h2 id="t-site">On your site</h2>
          <p>It moves to the part that you change.</p>
          <SiteFrame title="Your profile on the home page" draft={draft} />
        </section>
        <PortraitField
          url={avatar}
          name={base.name}
          onSaved={(url) => {
            setAvatar(url);
            setAt("about");
          }}
        />
      </div>
      <SaveBar form={form} />
    </div>
  );
}
