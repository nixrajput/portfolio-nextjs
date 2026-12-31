import type { ComponentProps, ReactNode } from "react";
import { CircleAlert, Globe } from "lucide-react";
import { GithubIcon, InstagramIcon, LinkedinIcon } from "@/components/brand/BrandIcons";
import { XIcon } from "@/components/brand/XIcon";

export const LIMIT = 1000;
export const LEAST = 20;

/** The link fields: name of the field, label, kind of the link on the card, icon, placeholder. */
export const LINKS = [
  [
    "linkedinUrl",
    "LinkedIn",
    "linkedin",
    LinkedinIcon,
    "yourprofile or https://linkedin.com/in/yourprofile",
  ],
  ["githubUrl", "GitHub", "github", GithubIcon, "yourusername or https://github.com/yourusername"],
  ["xUrl", "X", "x", XIcon, "@yourhandle or https://x.com/yourhandle"],
  [
    "instagramUrl",
    "Instagram",
    "instagram",
    InstagramIcon,
    "@yourhandle or https://instagram.com/yourhandle",
  ],
  ["websiteUrl", "Website", "website", Globe, "https://yoursite.com"],
] as const;

export type LinkName = (typeof LINKS)[number][0];
export type FieldName = "name" | "email" | "relationship" | "content" | LinkName;
export type Values = Partial<Record<FieldName, string>>;

export const TITLES: Record<FieldName, string> = {
  name: "Your name",
  email: "Your email",
  relationship: "How do you know me?",
  content: "Your testimonial",
  ...(Object.fromEntries(LINKS.map(([name, label]) => [name, label])) as Record<LinkName, string>),
};

// A copy of the rules of lib/validation/testimonial.ts, which would bring zod to the browser.
const EMAIL =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;
const HANDLE: Partial<Record<FieldName, RegExp>> = {
  linkedinUrl: /^[A-Za-z0-9-]{2,100}$/,
  githubUrl: /^[A-Za-z0-9-]{1,39}$/,
  xUrl: /^[A-Za-z0-9_]{1,15}$/,
  instagramUrl: /^[A-Za-z0-9._]{1,30}$/,
};

const isWebAddress = (value: string) => {
  if (/\p{Cc}/u.test(value)) return false;
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** The length that the server counts: a line break is sent as two characters. */
export const sizeOf = (text: string) => text.trim().replace(/\r?\n/g, "\r\n").length;

const s = (n: number) => (n === 1 ? "" : "s");

/** What is wrong with a value, in words for the writer. Empty when nothing is. */
export function check(name: FieldName, raw: string): string {
  const value = raw.trim();
  if (name === "name")
    return value.length < 2
      ? "Enter your name, at least 2 characters."
      : value.length > 80
        ? "Shorten your name to 80 characters."
        : "";
  if (name === "email")
    return EMAIL.test(value) && value.length <= 200
      ? ""
      : "Enter an email address like name@example.com.";
  if (name === "relationship")
    return value.length < 2
      ? 'Say how you know me, for example "Colleague".'
      : value.length > 120
        ? "Shorten this to 120 characters."
        : "";
  if (name === "content") {
    const over = sizeOf(value) - LIMIT;
    const under = LEAST - value.length;
    if (!value) return `Write a few words, at least ${LEAST} characters.`;
    if (under > 0) return `Write a little more, at least ${under} character${s(under)}.`;
    return over > 0 ? `Shorten your text by ${over} character${s(over)}.` : "";
  }
  if (!value) return "";
  if (value.length > 300) return "Shorten this link to 300 characters.";
  if (name === "websiteUrl")
    return isWebAddress(value) ? "" : "Enter a full address like https://yoursite.com.";
  const good = /^https?:\/\//i.test(value)
    ? isWebAddress(value)
    : HANDLE[name]!.test(value.replace(/^@/, ""));
  return good ? "" : `Enter your ${TITLES[name]} username or the link to your profile.`;
}

/** The id of a field on the page. */
export const idOf = (name: string) => `t-${name}`;

export function ErrorLine({ id, text, ...props }: { id: string; text?: string; role?: string }) {
  if (!text) return null;
  return (
    <p className="err" id={id} {...props}>
      <CircleAlert className="i" aria-hidden />
      <span>{text}</span>
    </p>
  );
}

/** What links a control to its hint and its message. */
export const wired = (name: FieldName, error: string | undefined, hint?: boolean) => ({
  id: idOf(name),
  name,
  "aria-invalid": error ? true : undefined,
  "aria-describedby":
    [hint && `${idOf(name)}-hint`, error && `${idOf(name)}-err`].filter(Boolean).join(" ") ||
    undefined,
});

/** A label, a control, a hint and the message of the field. */
export function Field({
  name,
  error,
  hint,
  children,
}: {
  name: FieldName;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={error ? "field bad" : "field"}>
      <label className="name-row" htmlFor={idOf(name)}>
        {TITLES[name]}
      </label>
      {children}
      {hint && (
        <p className="hint" id={`${idOf(name)}-hint`}>
          {hint}
        </p>
      )}
      <ErrorLine id={`${idOf(name)}-err`} text={error} />
    </div>
  );
}

/** "after" stands beside the input, not beside the label or the message. */
export function TextInput({
  name,
  error,
  hint,
  after,
  ...props
}: {
  name: FieldName;
  error?: string;
  hint?: ReactNode;
  after?: ReactNode;
} & ComponentProps<"input">) {
  const input = <input className="in" {...wired(name, error, !!hint)} {...props} />;
  return (
    <Field name={name} error={error} hint={hint}>
      {after ? (
        <div className="with-x">
          {input}
          {after}
        </div>
      ) : (
        input
      )}
    </Field>
  );
}
