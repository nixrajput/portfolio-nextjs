import {
  pgTable,
  pgEnum,
  serial,
  text,
  varchar,
  uuid,
  integer,
  boolean,
  jsonb,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

// profile — single-row table (id = 1 by convention)
export const profile = pgTable("profile", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  bio: text("bio").notNull(),
  // arbitrary stat blocks e.g. { years: 4, repos: 60, stars: 1200 }
  stats: jsonb("stats").$type<Record<string, string | number>>().notNull().default({}),
  roles: jsonb("roles").$type<string[]>().notNull().default([]),
  resumeUrl: text("resume_url"),
  avatarUrl: text("avatar_url"),
  // Hero "Currently ·" line above the name (admin-editable, no personal data).
  heroTagline: text("hero_tagline"),
  // Per-section show/hide, keyed by section id. Missing key = visible.
  sectionVisibility: jsonb("section_visibility")
    .$type<Record<string, boolean>>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// projects — curation rows; live stats merged from GitHub at request time
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  // GitHub slug only (e.g. "flutter_carousel_widget"), NOT full URL
  repo: varchar("repo", { length: 255 }).notNull().unique(),
  title: text("title").notNull(),
  customBlurb: text("custom_blurb"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  featured: boolean("featured").notNull().default(false),
  order: integer("order").notNull().default(0),
  hidden: boolean("hidden").notNull().default(false),
  // Quick-view media, uploaded to Vercel Blob via /api/admin/upload. A featured card
  // falls back to a generated gradient when coverImage is null, so this stays optional.
  coverImage: text("cover_image"),
  screenshots: jsonb("screenshots").$type<string[]>().notNull().default([]),
  kind: text("kind"),
  // Name of a file in public/art, without ".svg".
  art: text("art"),
  // An uploaded drawing. It goes inline into the page, so only cleanSvg may produce this text.
  artSvg: text("art_svg"),
});

export const experiences = pgTable("experiences", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(),
  org: text("org").notNull(),
  period: text("period").notNull(),
  location: text("location"),
  isCurrent: boolean("is_current").notNull().default(false),
  description: jsonb("description").$type<string[]>().notNull().default([]),
  order: integer("order").notNull().default(0),
});

export const skills = pgTable("skills", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  iconPath: text("icon_path").notNull(),
  category: text("category").notNull(),
  level: text("level"), // "Expert" | "Intermediate" | "Beginner"
  order: integer("order").notNull().default(0),
});

export const services = pgTable("services", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  shortDescription: text("short_description"),
  icon: text("icon"),
  drawing: text("drawing"),
  order: integer("order").notNull().default(0),
});

export const socialLinks = pgTable("social_links", {
  id: serial("id").primaryKey(),
  platform: text("platform").notNull(),
  url: text("url").notNull(),
  username: text("username"),
  order: integer("order").notNull().default(0),
});

export const fundingLinks = pgTable("funding_links", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  url: text("url").notNull(),
  primary: boolean("primary").notNull().default(false),
  drawing: text("drawing"),
  order: integer("order").notNull().default(0),
});

// Auth.js adapter tables (required by @auth/drizzle-adapter)
export const authUsers = pgTable("auth_users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
});

export const authAccounts = pgTable(
  "auth_accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })],
);

export const authSessions = pgTable("auth_sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const authVerificationTokens = pgTable(
  "auth_verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (verificationToken) => [
    primaryKey({
      columns: [verificationToken.identifier, verificationToken.token],
    }),
  ],
);

export const testimonialStatus = pgEnum("testimonial_status", ["pending", "approved", "rejected"]);

export const testimonials = pgTable("testimonials", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  // Soft identifier for the testimonial giver — used in the admin to flag
  // possible duplicate submissions (not a hard unique constraint).
  email: text("email"),
  relationship: text("relationship").notNull(),
  content: text("content").notNull(),
  imageUrl: text("image_url"),
  linkedinUrl: text("linkedin_url"),
  githubUrl: text("github_url"),
  xUrl: text("x_url"),
  instagramUrl: text("instagram_url"),
  websiteUrl: text("website_url"),
  status: testimonialStatus("status").notNull().default("pending"),
  featured: boolean("featured").notNull().default(false),
  order: integer("order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const taglines = pgTable("taglines", {
  id: uuid("id").primaryKey().defaultRandom(),
  text: text("text").notNull(),
  active: boolean("active").notNull().default(true),
  order: integer("order").default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const faqs = pgTable("faqs", {
  id: serial("id").primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  order: integer("order").notNull().default(0),
});

export const githubCache = pgTable("github_cache", {
  repo: varchar("repo", { length: 255 }).primaryKey(),
  stars: integer("stars").notNull().default(0),
  forks: integer("forks").notNull().default(0),
  language: text("language"),
  description: text("description"),
  homepage: text("homepage"),
  // First ~600 chars of the repo README, stripped of badges/HTML/frontmatter, for the
  // project quick view. Only the excerpt is stored: the full README would be several KB
  // per repo shipped to every visitor, and the quick view never shows more than this.
  readmeExcerpt: text("readme_excerpt"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

// Account-level GitHub stats (followers, public repo count) cached persistently
// so the About stats render instantly from the last-known-good row and refresh
// in the background - they never flash blank while a fresh fetch is in flight.
export const githubUserCache = pgTable("github_user_cache", {
  username: varchar("username", { length: 255 }).primaryKey(),
  followers: integer("followers").notNull().default(0),
  publicRepos: integer("public_repos").notNull().default(0),
  // Sum of stargazers across all owned public non-fork repos.
  totalStars: integer("total_stars").notNull().default(0),
  // Earliest year the user contributed on GitHub, for deriving "years building".
  firstContributionYear: integer("first_contribution_year"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

// Inferred types
export type Profile = typeof profile.$inferSelect;
export type NewProfile = typeof profile.$inferInsert;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Experience = typeof experiences.$inferSelect;
export type NewExperience = typeof experiences.$inferInsert;
export type Skill = typeof skills.$inferSelect;
export type NewSkill = typeof skills.$inferInsert;
export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;
export type SocialLink = typeof socialLinks.$inferSelect;
export type NewSocialLink = typeof socialLinks.$inferInsert;
export type FundingLink = typeof fundingLinks.$inferSelect;
export type NewFundingLink = typeof fundingLinks.$inferInsert;
export type Testimonial = typeof testimonials.$inferSelect;
export type NewTestimonial = typeof testimonials.$inferInsert;
export type Tagline = typeof taglines.$inferSelect;
export type NewTagline = typeof taglines.$inferInsert;
export type Faq = typeof faqs.$inferSelect;
export type NewFaq = typeof faqs.$inferInsert;
export type GithubCache = typeof githubCache.$inferSelect;
export type NewGithubCache = typeof githubCache.$inferInsert;
export type GithubUserCache = typeof githubUserCache.$inferSelect;
export type NewGithubUserCache = typeof githubUserCache.$inferInsert;
