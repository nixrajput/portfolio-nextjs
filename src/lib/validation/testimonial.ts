import { z } from "zod";
import { allDiffer, ONE_PLACE } from "@/lib/schemas";

export const TESTIMONIAL_STATUSES = ["pending", "approved", "rejected"] as const;
export type TestimonialStatus = (typeof TESTIMONIAL_STATUSES)[number];

// Only http(s) URLs are safe to store and later render as an href — reject
// other schemes (javascript:, data:, etc.) to avoid a stored-XSS vector.
function isSafeHttpUrl(v: string): boolean {
  if (/\p{Cc}/u.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

// Postgres takes no NUL, and the name stands in the subject of a mail.
const line = z.string().overwrite((v) => v.replace(/[\p{Cc}\u2028\u2029]+/gu, " "));

const link = z.string().trim().max(300, "Shorten this link to 300 characters.");

// A plain optional URL (e.g. personal website): empty -> undefined, otherwise
// must be a safe http(s) URL.
const optionalUrl = link
  .optional()
  .transform((v) => (v === "" || v === undefined ? undefined : v))
  .superRefine((v, ctx) => {
    if (v !== undefined && !isSafeHttpUrl(v)) {
      ctx.addIssue({ code: "custom", message: "Must be a valid URL" });
    }
  });

// Accepts a full URL or a bare handle. A handle is normalized to the canonical profile URL and
// a URL is kept only if it is safe http(s), so the stored value is always render-safe.
function socialHandle(baseUrl: string, handlePattern: RegExp, label: string) {
  return link
    .optional()
    .transform((v) => (v === "" || v === undefined ? undefined : v))
    .superRefine((v, ctx) => {
      if (v === undefined) return;
      if (/^https?:\/\//i.test(v)) {
        if (!isSafeHttpUrl(v)) {
          ctx.addIssue({ code: "custom", message: "Must be a valid URL" });
        }
        return;
      }
      if (!handlePattern.test(v.replace(/^@/, ""))) {
        ctx.addIssue({
          code: "custom",
          message: `Enter a valid ${label} username or URL`,
        });
      }
    })
    .transform((v) => {
      if (v === undefined) return undefined;
      if (/^https?:\/\//i.test(v)) return v;
      return `${baseUrl}${v.replace(/^@/, "")}`;
    });
}

// Per-platform handle rules (kept permissive; the goal is normalization, not
// strict platform validation).
const linkedinHandle = socialHandle(
  "https://www.linkedin.com/in/",
  /^[A-Za-z0-9-]{2,100}$/,
  "LinkedIn",
);
const githubHandle = socialHandle("https://github.com/", /^[A-Za-z0-9-]{1,39}$/, "GitHub");
const xHandle = socialHandle("https://x.com/", /^[A-Za-z0-9_]{1,15}$/, "X");
const instagramHandle = socialHandle(
  "https://instagram.com/",
  /^[A-Za-z0-9._]{1,30}$/,
  "Instagram",
);

export const submitTestimonialSchema = z.object({
  name: line.trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.email("Enter a valid email").trim().toLowerCase().max(200),
  relationship: line.trim().min(2, "Tell me how you know me").max(120),
  content: z
    .string()
    .overwrite((v) => v.replaceAll("\0", ""))
    .trim()
    .min(20, "Please write at least 20 characters")
    .max(1000, "Keep it under 1000 characters"),
  // Honeypot: must be empty. Bots fill it; humans never see it.
  website: z.string().max(0, "Spam detected").optional().default(""),
  // Social links — all optional; accept a username or a full URL.
  linkedinUrl: linkedinHandle,
  githubUrl: githubHandle,
  xUrl: xHandle,
  instagramUrl: instagramHandle,
  websiteUrl: optionalUrl,
});

export type SubmitTestimonialInput = z.infer<typeof submitTestimonialSchema>;

export const moderateTestimonialSchema = z.object({
  id: z.uuid(),
  action: z.enum(["approve", "reject", "wait", "delete", "feature", "unfeature"]),
});

export const reorderTestimonialsSchema = z.object({
  ids: z.array(z.uuid()).min(1).refine(allDiffer, ONE_PLACE),
});
