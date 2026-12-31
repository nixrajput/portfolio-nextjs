import { requirePublicEnv } from "@/lib/env";

/** The owner's profiles elsewhere, with the names that llms.txt writes on the links. */
export const PROFILES = [
  { name: "GitHub", url: "https://github.com/nixrajput" },
  { name: "LinkedIn", url: "https://www.linkedin.com/in/nixrajput" },
  { name: "X", url: "https://twitter.com/nixrajput07" },
  { name: "Instagram", url: "https://www.instagram.com/nixrajput" },
];

export const SITE = {
  // Canonical production origin (https://nixrajput.com), env-driven with no
  // hardcoded fallback. Fails the build loudly on the server if missing; on the
  // client it never throws (would crash hydration) since Next inlines the value.
  url: requirePublicEnv("NEXT_PUBLIC_SITE_URL"),
  name: "Nikhil Rajput",
  title: "Nikhil Rajput - Software Engineer & AI Lead",
  description:
    "Nikhil Rajput is a Software Development Engineer and AI Lead from India who builds fast, reliable web and mobile products across modern front-end and back-end stacks.",
  handle: "@nixrajput07",
  sameAs: PROFILES.map((p) => p.url),
} as const;
