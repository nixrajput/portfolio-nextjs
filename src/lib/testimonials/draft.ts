/** The text of the form, kept for this tab. Never the email address and never the photo. */
const KEY = "testimonial-draft";
const KEPT = [
  "name",
  "relationship",
  "content",
  "linkedinUrl",
  "githubUrl",
  "xUrl",
  "instagramUrl",
  "websiteUrl",
];

/** The kept answers with text in them. */
const only = (values: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values ?? {}).filter(
      ([name, value]) => KEPT.includes(name) && typeof value === "string" && value.trim() !== "",
    ),
  );

export function readDraft(): Record<string, string> | null {
  try {
    const draft = only(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
    return Object.keys(draft).length ? draft : null;
  } catch {
    return null;
  }
}

export function keepDraft(values: Record<string, string>): void {
  const draft = only(values);
  try {
    if (Object.keys(draft).length) sessionStorage.setItem(KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(KEY);
  } catch {
    // A browser that blocks storage keeps nothing. The form works without it.
  }
}

export const forgetDraft = (): void => keepDraft({});
