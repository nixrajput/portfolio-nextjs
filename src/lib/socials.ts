/** The address of the "email" link. Empty unless it is a mailto link. */
export function emailOf(socials: { platform: string; url: string }[]): string {
  const link = socials.find((s) => s.platform.toLowerCase() === "email")?.url ?? "";
  return /^mailto:/i.test(link) ? link.slice("mailto:".length) : "";
}
