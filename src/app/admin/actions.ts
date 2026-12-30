"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  profile,
  projects,
  experiences,
  skills,
  services,
  socialLinks,
  fundingLinks,
  faqs,
  taglines,
} from "@/db/schema";
import {
  profileInsertSchema,
  projectInsertSchema,
  experienceInsertSchema,
  skillInsertSchema,
  serviceInsertSchema,
  socialLinkInsertSchema,
  fundingLinkInsertSchema,
  faqInsertSchema,
  taglineInsertSchema,
  reorderSchema,
  reorderTaglinesSchema,
  type ProfileInput,
  type ProjectInput,
  type ExperienceInput,
  type SkillInput,
  type ServiceInput,
  type SocialLinkInput,
  type FundingLinkInput,
  type FaqInput,
  type TaglineInput,
  type ReorderInput,
} from "@/lib/schemas";
import { auth } from "@/auth";
import { revalidatePortfolio } from "@/lib/revalidate";
import { isAllowedImageHost } from "@/lib/image-hosts";
import { mustExist, saveOrder } from "@/lib/orders";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
}

// ---------- Profile (singleton row) ----------
export async function updateProfile(input: ProfileInput): Promise<void> {
  await requireAdmin();
  const data = profileInsertSchema.parse(input);
  // Profile is a singleton, but its serial id drifts after a reseed — so target
  // the existing row by its actual id (or insert if the table is empty) rather
  // than assuming id=1.
  const [existing] = await db.select({ id: profile.id }).from(profile).limit(1);
  if (existing) {
    await db
      .update(profile)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(profile.id, existing.id));
  } else {
    await db.insert(profile).values(data);
  }
  revalidatePortfolio();
}

/**
 * The avatar commits on upload instead of on form submit, so it needs an action of its own. It is
 * the only writer of this column - the profile form no longer submits it, which is what stops a
 * Save mid-upload from putting the previous URL back.
 */
export async function setProfileAvatar(url: string | null): Promise<void> {
  await requireAdmin();
  // httpUrl rejects javascript:/data:, which this value reaches an <img src> as.
  const avatarUrl = profileInsertSchema.shape.avatarUrl.parse(url || null) ?? null;
  // Rejected here rather than on render: a bad host fails silently on the public page only.
  if (avatarUrl && !isAllowedImageHost(avatarUrl)) {
    throw new Error("That image host is not allowed. Upload the file instead of linking to it.");
  }
  const [existing] = await db.select({ id: profile.id }).from(profile).limit(1);
  if (!existing) throw new Error("No profile row to attach an avatar to. Seed the profile first.");
  await db
    .update(profile)
    .set({ avatarUrl, updatedAt: new Date() })
    .where(eq(profile.id, existing.id));
  revalidatePortfolio();
}

// Save the homepage section-visibility map (dashboard Save button). Merges the
// submitted keys into the existing map so any section not in the form keeps its
// state.
export async function setSectionVisibility(map: Record<string, boolean>): Promise<void> {
  await requireAdmin();
  const [existing] = await db
    .select({ id: profile.id, sectionVisibility: profile.sectionVisibility })
    .from(profile)
    .limit(1);
  if (!existing) return;
  const next = { ...(existing.sectionVisibility ?? {}), ...map };
  await db
    .update(profile)
    .set({ sectionVisibility: next, updatedAt: new Date() })
    .where(eq(profile.id, existing.id));
  revalidatePortfolio();
}

// ---------- Projects ----------
/** The browser sends the cleaned drawing back, so it is cleaned again and never trusted. */
async function projectRow(input: ProjectInput): Promise<ProjectInput> {
  const data = projectInsertSchema.parse(input);
  if (!data.artSvg) return data;
  const { cleanSvg } = await import("@/lib/art/clean");
  return { ...data, artSvg: cleanSvg(data.artSvg) };
}

export async function createProject(input: ProjectInput): Promise<void> {
  await requireAdmin();
  const data = await projectRow(input);
  await db.insert(projects).values(data);
  revalidatePortfolio();
}

export async function updateProject(id: number, input: ProjectInput): Promise<void> {
  await requireAdmin();
  const data = await projectRow(input);
  mustExist(
    await db.update(projects).set(data).where(eq(projects.id, id)).returning({ id: projects.id }),
  );
  revalidatePortfolio();
}

export async function deleteProject(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(projects).where(eq(projects.id, id));
  revalidatePortfolio();
}

export async function reorderProjects(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(projects, items);
  revalidatePortfolio();
}

// ---------- Experiences ----------
export async function createExperience(input: ExperienceInput): Promise<void> {
  await requireAdmin();
  await db.insert(experiences).values(experienceInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateExperience(id: number, input: ExperienceInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(experiences)
      .set(experienceInsertSchema.parse(input))
      .where(eq(experiences.id, id))
      .returning({ id: experiences.id }),
  );
  revalidatePortfolio();
}

export async function deleteExperience(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(experiences).where(eq(experiences.id, id));
  revalidatePortfolio();
}

export async function reorderExperiences(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(experiences, items);
  revalidatePortfolio();
}

// ---------- Skills ----------
export async function createSkill(input: SkillInput): Promise<void> {
  await requireAdmin();
  await db.insert(skills).values(skillInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateSkill(id: number, input: SkillInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(skills)
      .set(skillInsertSchema.parse(input))
      .where(eq(skills.id, id))
      .returning({ id: skills.id }),
  );
  revalidatePortfolio();
}

export async function deleteSkill(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(skills).where(eq(skills.id, id));
  revalidatePortfolio();
}

export async function reorderSkills(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(skills, items);
  revalidatePortfolio();
}

// ---------- Services ----------
export async function createService(input: ServiceInput): Promise<void> {
  await requireAdmin();
  await db.insert(services).values(serviceInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateService(id: number, input: ServiceInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(services)
      .set(serviceInsertSchema.parse(input))
      .where(eq(services.id, id))
      .returning({ id: services.id }),
  );
  revalidatePortfolio();
}

export async function deleteService(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(services).where(eq(services.id, id));
  revalidatePortfolio();
}

export async function reorderServices(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(services, items);
  revalidatePortfolio();
}

// ---------- SocialLinks ----------
export async function createSocialLink(input: SocialLinkInput): Promise<void> {
  await requireAdmin();
  await db.insert(socialLinks).values(socialLinkInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateSocialLink(id: number, input: SocialLinkInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(socialLinks)
      .set(socialLinkInsertSchema.parse(input))
      .where(eq(socialLinks.id, id))
      .returning({ id: socialLinks.id }),
  );
  revalidatePortfolio();
}

export async function deleteSocialLink(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(socialLinks).where(eq(socialLinks.id, id));
  revalidatePortfolio();
}

export async function reorderSocialLinks(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(socialLinks, items);
  revalidatePortfolio();
}

// ---------- FundingLinks ----------
export async function createFundingLink(input: FundingLinkInput): Promise<void> {
  await requireAdmin();
  await db.insert(fundingLinks).values(fundingLinkInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateFundingLink(id: number, input: FundingLinkInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(fundingLinks)
      .set(fundingLinkInsertSchema.parse(input))
      .where(eq(fundingLinks.id, id))
      .returning({ id: fundingLinks.id }),
  );
  revalidatePortfolio();
}

export async function deleteFundingLink(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(fundingLinks).where(eq(fundingLinks.id, id));
  revalidatePortfolio();
}

export async function reorderFundingLinks(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(fundingLinks, items);
  revalidatePortfolio();
}

// ---------- FAQs ----------
export async function createFaq(input: FaqInput): Promise<void> {
  await requireAdmin();
  await db.insert(faqs).values(faqInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateFaq(id: number, input: FaqInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(faqs)
      .set(faqInsertSchema.parse(input))
      .where(eq(faqs.id, id))
      .returning({ id: faqs.id }),
  );
  revalidatePortfolio();
}

export async function deleteFaq(id: number): Promise<void> {
  await requireAdmin();
  await db.delete(faqs).where(eq(faqs.id, id));
  revalidatePortfolio();
}

export async function reorderFaqs(input: ReorderInput): Promise<void> {
  await requireAdmin();
  const { items } = reorderSchema.parse(input);
  await saveOrder(faqs, items);
  revalidatePortfolio();
}

// ---------- Taglines ----------
export async function createTagline(input: TaglineInput): Promise<void> {
  await requireAdmin();
  await db.insert(taglines).values(taglineInsertSchema.parse(input));
  revalidatePortfolio();
}

export async function updateTagline(id: string, input: TaglineInput): Promise<void> {
  await requireAdmin();
  mustExist(
    await db
      .update(taglines)
      .set(taglineInsertSchema.parse(input))
      .where(eq(taglines.id, id))
      .returning({ id: taglines.id }),
  );
  revalidatePortfolio();
}

export async function deleteTagline(id: string): Promise<void> {
  await requireAdmin();
  await db.delete(taglines).where(eq(taglines.id, id));
  revalidatePortfolio();
}

export async function reorderTaglines(ids: string[]): Promise<void> {
  await requireAdmin();
  const items = reorderTaglinesSchema.parse(ids).map((id, order) => ({ id, order }));
  await saveOrder(taglines, items);
  revalidatePortfolio();
}
