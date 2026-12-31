// Server only, and private: it holds email addresses. A page awaits requireAdminPage() before.
import { asc } from "drizzle-orm";
import type { VoiceView } from "@/components/testimonials/Voice";
import { db } from "@/db/client";
import { testimonials } from "@/db/schema";
import type { TestimonialStatus } from "@/lib/validation/testimonial";

/** A testimonial as the admin panel shows it. */
export type Word = {
  id: string;
  status: TestimonialStatus;
  featured: boolean;
  email: string | null;
  /** Another testimonial has the same email address. */
  twice: boolean;
  /** "2026-12-29, 9:14 PM IST" */
  sent: string;
  voice: VoiceView;
};

const IST = { timeZone: "Asia/Kolkata" } as const;
const day = new Intl.DateTimeFormat("en-CA", { ...IST, dateStyle: "short" });
const time = new Intl.DateTimeFormat("en-US", { ...IST, timeStyle: "short" });

export async function getWords(): Promise<Word[]> {
  const rows = await db
    .select()
    .from(testimonials)
    .orderBy(asc(testimonials.order), asc(testimonials.createdAt));
  const sender = (email: string | null) => email?.trim().toLowerCase() ?? "";
  const seen = new Map<string, number>();
  for (const { email } of rows) seen.set(sender(email), (seen.get(sender(email)) ?? 0) + 1);

  return rows.map((row) => {
    const urls = {
      linkedin: row.linkedinUrl,
      github: row.githubUrl,
      x: row.xUrl,
      instagram: row.instagramUrl,
      website: row.websiteUrl,
    };
    return {
      id: row.id,
      status: row.status,
      featured: row.featured,
      email: row.email,
      twice: sender(row.email) !== "" && seen.get(sender(row.email))! > 1,
      sent: `${day.format(row.createdAt)}, ${time.format(row.createdAt)} IST`,
      voice: {
        name: row.name,
        relationship: row.relationship,
        content: row.content,
        imageUrl: row.imageUrl,
        links: (["linkedin", "github", "x", "instagram", "website"] as const).flatMap((kind) =>
          urls[kind] ? [{ kind, url: urls[kind] }] : [],
        ),
      },
    };
  });
}
