import { z } from "zod";
import type { HomeData } from "@/lib/home-data";
import { FALLBACK_AVATAR, isAllowedImageHost } from "@/lib/image-hosts";
import { BIO_MAX, LINE_MAX, ROLES_MAX } from "@/lib/limits";
import { PALETTE_IDS, type PaletteId } from "@/lib/palettes";
import { emailOf } from "@/lib/socials";

/** What an admin page wants to see before it is saved. What is missing shows as it is saved. */
export type PreviewDraft = {
  visible?: Record<string, boolean>;
  /** Empty: no tagline. */
  tagline?: string;
  socials?: { platform: string; url: string }[];
  profile?: {
    name: string;
    heroTagline: string;
    roles: string[];
    bio: string;
    avatarUrl: string | null;
  };
  look?: { dark: boolean; palette: PaletteId };
  /** The id of a section, "hero" or "drop". One that does not show leads to the one before it. */
  at?: string;
};

/** Every place of the page, in its order. */
export const PLACES = [
  "hero",
  "drop",
  "about",
  "skills",
  "experience",
  "projects",
  "services",
  "testimonials",
  "support",
  "faq",
  "contact",
] as const;

const line = z.string().max(LINE_MAX);

// next/image throws in development on a host that it does not know.
const shows = (src: string) =>
  /^\/(?![/\\])/.test(src) || (src.startsWith("https://") && isAllowedImageHost(src));

/**
 * Never an address that can run a script. One field that does not fit refuses the whole draft, so
 * the page that sends it keeps to these limits.
 */
export const previewDraftSchema = z.strictObject({
  visible: z
    .record(z.string(), z.boolean())
    .refine((sections) => Object.keys(sections).length <= 50)
    .optional(),
  tagline: line.optional(),
  socials: z
    .array(
      z.strictObject({
        platform: line,
        url: z
          .string()
          .max(2000)
          .regex(/^(https?:\/\/|mailto:)/i),
      }),
    )
    .max(50)
    .optional(),
  profile: z
    .strictObject({
      name: line,
      heroTagline: line,
      roles: z.array(line).max(ROLES_MAX),
      bio: z.string().max(BIO_MAX),
      avatarUrl: z.string().max(2000).refine(shows).nullable(),
    })
    .optional(),
  look: z
    .strictObject({ dark: z.boolean(), palette: z.enum(PALETTE_IDS as [PaletteId]) })
    .optional(),
  at: z.enum(PLACES).optional(),
}) satisfies z.ZodType<PreviewDraft>;

export function mergeDraft(data: HomeData, draft: PreviewDraft): HomeData {
  const { visible, tagline, profile } = draft;
  const socials = draft.socials?.map((s, order) => ({ ...s, username: "", order }));
  return {
    ...data,
    visible: { ...data.visible, ...visible },
    tagline: tagline === undefined ? data.tagline : tagline.trim() || null,
    ...(socials && { socials, email: emailOf(socials) }),
    ...(profile && {
      profile: {
        ...data.profile,
        ...profile,
        avatarUrl: profile.avatarUrl ?? FALLBACK_AVATAR,
      },
    }),
  };
}
