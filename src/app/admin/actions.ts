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
import { attempt, read } from "@/lib/admin-action";
import { InvalidError, SignedOutError, type ActionResult } from "@/lib/admin-error";
import { putBack, takeOut } from "@/lib/undo";
import { revalidatePortfolio } from "@/lib/revalidate";
import { revalidatePath } from "next/cache";
import { isAllowedImageHost } from "@/lib/image-hosts";
import { mustExist, saveOrder } from "@/lib/orders";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) throw new SignedOutError();
}

// ---------- Profile (singleton row) ----------
export async function updateProfile(input: ProfileInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const data = read(profileInsertSchema, input);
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
  });
}

/**
 * The avatar commits on upload instead of on form submit, so it needs an action of its own. It is
 * the only writer of this column - the profile form no longer submits it, which is what stops a
 * Save mid-upload from putting the previous URL back.
 */
export async function setProfileAvatar(url: string | null): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    // httpUrl rejects javascript:/data:, which this value reaches an <img src> as.
    const avatarUrl = read(profileInsertSchema.shape.avatarUrl, url || null) ?? null;
    // Rejected here rather than on render: a bad host fails silently on the public page only.
    if (avatarUrl && !isAllowedImageHost(avatarUrl)) {
      throw new InvalidError("That image host is not allowed. Upload the file instead.");
    }
    const [existing] = await db.select({ id: profile.id }).from(profile).limit(1);
    if (!existing) throw new InvalidError("Save your profile first, then add the portrait.");
    await db
      .update(profile)
      .set({ avatarUrl, updatedAt: new Date() })
      .where(eq(profile.id, existing.id));
    revalidatePortfolio();
  });
}

// Save the homepage section-visibility map (dashboard Save button). Merges the
// submitted keys into the existing map so any section not in the form keeps its
// state.
export async function setSectionVisibility(map: Record<string, boolean>): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const [existing] = await db
      .select({ id: profile.id, sectionVisibility: profile.sectionVisibility })
      .from(profile)
      .limit(1);
    if (!existing) throw new InvalidError("Save your profile first.");
    const next = { ...(existing.sectionVisibility ?? {}), ...map };
    await db
      .update(profile)
      .set({ sectionVisibility: next, updatedAt: new Date() })
      .where(eq(profile.id, existing.id));
    revalidatePortfolio();
  });
}

// ---------- Projects ----------
/** The browser sends the cleaned drawing back, so it is cleaned again and never trusted. */
async function withCleanArt<T extends Partial<ProjectInput>>(data: T): Promise<T> {
  if (!data.artSvg) return data;
  const { cleanSvg, SvgError } = await import("@/lib/art/clean");
  try {
    return { ...data, artSvg: cleanSvg(data.artSvg) };
  } catch (error) {
    if (error instanceof SvgError) throw new InvalidError(error.message);
    throw error;
  }
}

export async function createProject(input: ProjectInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const data = await withCleanArt(read(projectInsertSchema, input));
    await db.insert(projects).values(data);
    revalidatePortfolio();
  });
}

/** Writes only the fields that the input has, so a change made elsewhere since then stays. */
export async function updateProject(
  id: number,
  input: Partial<ProjectInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const all = Object.entries(read(projectInsertSchema.partial(), input));
    // The schema also fills in defaults for the fields that are missing.
    const given = all.filter(([key]) => input[key as keyof ProjectInput] !== undefined);
    const data = await withCleanArt(Object.fromEntries(given) as Partial<ProjectInput>);
    mustExist(
      await db.update(projects).set(data).where(eq(projects.id, id)).returning({ id: projects.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteProject(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("projects", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderProjects(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(projects, items);
    revalidatePortfolio();
  });
}

// ---------- Experiences ----------
export async function createExperience(input: ExperienceInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await db.insert(experiences).values(read(experienceInsertSchema, input));
    revalidatePortfolio();
  });
}

export async function updateExperience(id: number, input: ExperienceInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    mustExist(
      await db
        .update(experiences)
        .set(read(experienceInsertSchema, input))
        .where(eq(experiences.id, id))
        .returning({ id: experiences.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteExperience(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("experiences", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderExperiences(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(experiences, items);
    revalidatePortfolio();
  });
}

// ---------- Skills ----------
export async function createSkill(input: SkillInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await db.insert(skills).values(read(skillInsertSchema, input));
    revalidatePortfolio();
  });
}

export async function updateSkill(id: number, input: SkillInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    mustExist(
      await db
        .update(skills)
        .set(read(skillInsertSchema, input))
        .where(eq(skills.id, id))
        .returning({ id: skills.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteSkill(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("skills", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderSkills(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(skills, items);
    revalidatePortfolio();
  });
}

// ---------- Services ----------
export async function createService(input: ServiceInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await db.insert(services).values(read(serviceInsertSchema, input));
    revalidatePortfolio();
  });
}

export async function updateService(id: number, input: ServiceInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    mustExist(
      await db
        .update(services)
        .set(read(serviceInsertSchema, input))
        .where(eq(services.id, id))
        .returning({ id: services.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteService(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("services", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderServices(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(services, items);
    revalidatePortfolio();
  });
}

// ---------- SocialLinks ----------
export async function createSocialLink(input: SocialLinkInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await db.insert(socialLinks).values(read(socialLinkInsertSchema, input));
    revalidatePortfolio();
  });
}

export async function updateSocialLink(id: number, input: SocialLinkInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    mustExist(
      await db
        .update(socialLinks)
        .set(read(socialLinkInsertSchema, input))
        .where(eq(socialLinks.id, id))
        .returning({ id: socialLinks.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteSocialLink(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("socialLinks", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderSocialLinks(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(socialLinks, items);
    revalidatePortfolio();
  });
}

// ---------- FundingLinks ----------
// The site has one main link, so a new one takes the place of the old one.
export async function createFundingLink(input: FundingLinkInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const data = read(fundingLinkInsertSchema, input);
    await db.transaction(async (tx) => {
      if (data.primary) await tx.update(fundingLinks).set({ primary: false });
      await tx.insert(fundingLinks).values(data);
    });
    revalidatePortfolio();
  });
}

export async function updateFundingLink(
  id: number,
  input: FundingLinkInput,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const data = read(fundingLinkInsertSchema, input);
    await db.transaction(async (tx) => {
      if (data.primary) await tx.update(fundingLinks).set({ primary: false });
      mustExist(
        await tx
          .update(fundingLinks)
          .set(data)
          .where(eq(fundingLinks.id, id))
          .returning({ id: fundingLinks.id }),
      );
    });
    revalidatePortfolio();
  });
}

export async function deleteFundingLink(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("fundingLinks", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderFundingLinks(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(fundingLinks, items);
    revalidatePortfolio();
  });
}

// ---------- FAQs ----------
export async function createFaq(input: FaqInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await db.insert(faqs).values(read(faqInsertSchema, input));
    revalidatePortfolio();
  });
}

export async function updateFaq(id: number, input: FaqInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    mustExist(
      await db
        .update(faqs)
        .set(read(faqInsertSchema, input))
        .where(eq(faqs.id, id))
        .returning({ id: faqs.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteFaq(id: number): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("faqs", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderFaqs(input: ReorderInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { items } = read(reorderSchema, input);
    await saveOrder(faqs, items);
    revalidatePortfolio();
  });
}

// ---------- Taglines ----------
export async function createTagline(input: TaglineInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await db.insert(taglines).values(read(taglineInsertSchema, input));
    revalidatePortfolio();
  });
}

export async function updateTagline(id: string, input: TaglineInput): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    mustExist(
      await db
        .update(taglines)
        .set(read(taglineInsertSchema, input))
        .where(eq(taglines.id, id))
        .returning({ id: taglines.id }),
    );
    revalidatePortfolio();
  });
}

export async function deleteTagline(id: string): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const undo = await takeOut("taglines", id);
    revalidatePortfolio();
    return undo;
  });
}

export async function reorderTaglines(ids: string[]): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const items = read(reorderTaglinesSchema, ids).map((id, order) => ({ id, order }));
    await saveOrder(taglines, items);
    revalidatePortfolio();
  });
}

// ---------- Undo ----------
/** Brings back what a delete removed, with its id and its place. */
export async function restoreDeleted(token: string): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await putBack(token);
    revalidatePath("/admin/testimonials");
    revalidatePortfolio();
  });
}
