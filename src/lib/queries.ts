import { asc, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import {
  profile,
  experiences,
  skills,
  services,
  socialLinks,
  fundingLinks,
  taglines,
  faqs,
  testimonials,
} from "@/db/schema";
import type { Experience, Skill, Service, Faq } from "@/db/schema";
import { getProjects } from "@/lib/projects";
import type { MergedProject } from "@/lib/projects";
import { getCachedUserStats } from "@/lib/github-cache";
import { professionalYears } from "@/lib/experience";
import type { VoiceView } from "@/components/testimonials/Voice";

// Bundled asset shown when the profile has no avatar set yet (e.g. before the
// admin uploads one). Served from `public/`, so a relative src is correct here.
const FALLBACK_AVATAR = "/images/nikhil.png";

// GitHub account backing the live stats (same owner as the curated repos).
const GITHUB_USERNAME = "nixrajput";

// ── Public row types ────────────────────────────────────────────────────────

export type ExperienceRow = Experience;
export type SkillRow = Skill;
export type ServiceRow = Service;

export type SocialRow = {
  platform: string;
  url: string;
  username: string;
  order: number;
};

export type FundingRow = {
  label: string;
  url: string;
  primary: boolean;
  drawing: string | null;
  order: number;
};

// ── Re-export ────────────────────────────────────────────────────────────────

export type { MergedProject };
export { getProjects as getProjectsMerged };

// ── Helpers ──────────────────────────────────────────────────────────────────

export async function getProfile(): Promise<{
  name: string;
  bio: string;
  roles: string[];
  avatarUrl: string;
  resumeUrl: string;
  heroTagline: string | null;
  sectionVisibility: Record<string, boolean>;
  stats: {
    years: number | null;
    repos: number | null;
    stars: number | null;
    followers: number | null;
  };
}> {
  const rows = await db.select().from(profile);
  const row = rows[0];
  if (!row) throw new Error("Profile row not found");

  const s = row.stats as Record<string, unknown>;

  // Served from the last-known-good cache row so they never flash blank, falling back to the
  // seeded stats only on a cold cache with a failed first fetch.
  const userStats = await getCachedUserStats(GITHUB_USERNAME);
  // null, not 0, when neither GitHub nor the profile has the number.
  const followers = userStats ? userStats.followers : Number(s.followers) || null;
  const repos =
    userStats && userStats.publicRepos > 0 ? userStats.publicRepos : Number(s.repos) || null;
  const stars =
    userStats && userStats.totalStars > 0 ? userStats.totalStars : Number(s.stars) || null;

  // Years is NOT GitHub-derived: it is professional experience, taken from the experience
  // rows. GitHub's first-contribution year answers a different question (how long the
  // account has existed) and counted hobby years as professional ones.
  const periods = await db.select({ period: experiences.period }).from(experiences);
  const years = professionalYears(periods.map((p) => p.period)) ?? (Number(s.years) || null);

  return {
    name: row.name,
    bio: row.bio,
    avatarUrl: (row.avatarUrl as string) || FALLBACK_AVATAR,
    resumeUrl: (row.resumeUrl as string) ?? "",
    heroTagline: row.heroTagline ?? null,
    sectionVisibility: (row.sectionVisibility as Record<string, boolean>) ?? {},
    roles: row.roles,
    stats: { years, repos, stars, followers },
  };
}

export async function getExperiences(): Promise<ExperienceRow[]> {
  return db.select().from(experiences).orderBy(asc(experiences.order));
}

export async function getSkills(): Promise<SkillRow[]> {
  return db.select().from(skills).orderBy(asc(skills.order));
}

export async function getServices(): Promise<ServiceRow[]> {
  return db.select().from(services).orderBy(asc(services.order));
}

export type FaqRow = Faq;

export async function getFaqs(): Promise<FaqRow[]> {
  return db.select().from(faqs).orderBy(asc(faqs.order));
}

export type TestimonialRow = VoiceView & { id: string };

/** The approved testimonials, the featured ones first. The email address stays on the server. */
export async function getTestimonials(): Promise<TestimonialRow[]> {
  const rows = await db
    .select({
      id: testimonials.id,
      name: testimonials.name,
      relationship: testimonials.relationship,
      content: testimonials.content,
      imageUrl: testimonials.imageUrl,
      linkedin: testimonials.linkedinUrl,
      github: testimonials.githubUrl,
      x: testimonials.xUrl,
      instagram: testimonials.instagramUrl,
      website: testimonials.websiteUrl,
    })
    .from(testimonials)
    .where(eq(testimonials.status, "approved"))
    .orderBy(desc(testimonials.featured), asc(testimonials.order));
  return rows.map(({ id, name, relationship, content, imageUrl, ...urls }) => ({
    id,
    name,
    relationship,
    content,
    imageUrl,
    links: (["linkedin", "github", "x", "instagram", "website"] as const).flatMap((kind) =>
      urls[kind] ? [{ kind, url: urls[kind] }] : [],
    ),
  }));
}

export async function getSocialLinks(): Promise<SocialRow[]> {
  const rows = await db.select().from(socialLinks).orderBy(asc(socialLinks.order));
  return rows.map((r) => ({
    platform: r.platform,
    url: r.url,
    username: r.username ?? "",
    order: r.order,
  }));
}

export async function getFundingLinks(): Promise<FundingRow[]> {
  const rows = await db.select().from(fundingLinks).orderBy(asc(fundingLinks.order));
  return rows.map((r) => ({
    label: r.label,
    url: r.url,
    primary: r.primary,
    drawing: r.drawing,
    order: r.order,
  }));
}

// The pick happens in JS, so the tagline rotates once per ISR regeneration rather than per
// visitor - see the revalidate window in app/page.tsx.
export async function getRandomTagline(): Promise<string | null> {
  const rows = await db.select().from(taglines).where(eq(taglines.active, true));
  if (rows.length === 0) return null;
  const pick = rows[Math.floor(Math.random() * rows.length)];
  return pick.text;
}
