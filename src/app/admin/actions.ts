"use server";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  profile,
  projects,
  githubCache,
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
  addProjectsSchema,
  fillTagsSchema,
  experienceInsertSchema,
  skillInsertSchema,
  serviceInsertSchema,
  socialLinkInsertSchema,
  fundingLinkInsertSchema,
  faqInsertSchema,
  taglineInsertSchema,
  reorderSchema,
  reorderTaglinesSchema,
  sectionVisibilitySchema,
  type ProfileInput,
  type ProjectInput,
  type AddProjectsInput,
  type FillTagsInput,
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
import { attempt, read, readChanges } from "@/lib/admin-action";
import { InvalidError, SignedOutError, type ActionResult } from "@/lib/admin-error";
import { listPublicRepos } from "@/lib/github";
import { OWNER } from "@/lib/projects";
import { putBack, takeOut } from "@/lib/undo";
import { revalidatePortfolio } from "@/lib/revalidate";
import { revalidatePath } from "next/cache";
import { isAllowedImageHost } from "@/lib/image-hosts";
import { saveChanges, saveOrder } from "@/lib/orders";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) throw new SignedOutError();
}

// Every update writes only the fields that its input has, so a change made elsewhere stays.

// ---------- Profile (singleton row) ----------
export async function updateProfile(input: Partial<ProfileInput>): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    // Profile is a singleton, but its serial id drifts after a reseed — so target
    // the existing row by its actual id (or insert if the table is empty) rather
    // than assuming id=1.
    const [existing] = await db.select({ id: profile.id }).from(profile).limit(1);
    if (existing) {
      await db
        .update(profile)
        .set({ ...readChanges(profileInsertSchema, input), updatedAt: new Date() })
        .where(eq(profile.id, existing.id));
    } else {
      await db.insert(profile).values(read(profileInsertSchema, input));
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

/** Switches sections on or off. One statement, so two switches at the same moment both count. */
export async function setSectionVisibility(map: Record<string, boolean>): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const given = JSON.stringify(read(sectionVisibilitySchema, map));
    const rows = await db
      .update(profile)
      .set({
        sectionVisibility: sql`${profile.sectionVisibility} || ${given}::jsonb`,
        updatedAt: new Date(),
      })
      .returning({ id: profile.id });
    if (!rows.length) throw new InvalidError("Save your profile first.");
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

/** "count" says how many records were written. */
type CountResult = ActionResult & { count?: number };

/**
 * Adds repositories from GitHub, all or none. One that is a project already is skipped. Nobody asks
 * GitHub for a hidden project, so its numbers and texts are stored here. They count as old and have
 * no README, so the first visit after it is switched on fetches everything (getCachedRepoData).
 */
export async function addProjects(input: AddProjectsInput): Promise<CountResult> {
  let count = 0;
  const result = await attempt(async () => {
    await requireAdmin();
    const { projects: wanted } = read(addProjectsSchema, input);
    const live = await listPublicRepos(OWNER).catch((error) => {
      console.error("Added without the data of GitHub:", error);
      return [];
    });
    await db.transaction(async (tx) => {
      const rows = await tx.select({ repo: projects.repo, order: projects.order }).from(projects);
      const taken = new Set(rows.map((p) => p.repo.toLowerCase()));
      const first = Math.max(-1, ...rows.map((p) => p.order)) + 1;
      const fresh = wanted
        .filter((p) => !taken.has(p.repo.toLowerCase()))
        .map((p, i) => ({ ...p, hidden: true, featured: false, order: first + i }));
      if (!fresh.length) return;
      const added = await tx
        .insert(projects)
        .values(fresh)
        .onConflictDoNothing({ target: projects.repo })
        .returning({ repo: projects.repo });
      count = added.length;
      const known = live
        .filter((r) => added.some((p) => p.repo === r.name))
        .map((r) => ({
          repo: r.name,
          stars: r.stargazers_count,
          forks: r.forks_count,
          language: r.language,
          description: r.description,
          homepage: r.homepage,
          readmeExcerpt: null,
          fetchedAt: new Date(0),
        }));
      if (!known.length) return;
      // A project that he deleted once still has its row. Its README stays until the next refresh.
      await tx
        .insert(githubCache)
        .values(known)
        .onConflictDoUpdate({
          target: githubCache.repo,
          set: {
            stars: sql`excluded.stars`,
            forks: sql`excluded.forks`,
            language: sql`excluded.language`,
            description: sql`excluded.description`,
            homepage: sql`excluded.homepage`,
            fetchedAt: sql`excluded.fetched_at`,
          },
        });
    });
    revalidatePortfolio();
  });
  return result.ok ? { ...result, count } : result;
}

/** Gives tags to projects that have none at the moment of the write. */
export async function fillEmptyTags(input: FillTagsInput): Promise<CountResult> {
  let count = 0;
  const result = await attempt(async () => {
    await requireAdmin();
    const { projects: wanted } = read(fillTagsSchema, input);
    await db.transaction(async (tx) => {
      for (const { repo, tags } of wanted) {
        const written = await tx
          .update(projects)
          .set({ tags })
          .where(and(eq(projects.repo, repo), sql`${projects.tags} = '[]'::jsonb`))
          .returning({ id: projects.id });
        count += written.length;
      }
    });
    revalidatePortfolio();
  });
  return result.ok ? { ...result, count } : result;
}

export async function updateProject(
  id: number,
  input: Partial<ProjectInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const data = await withCleanArt(readChanges(projectInsertSchema, input));
    await saveChanges(projects, id, data);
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

export async function updateExperience(
  id: number,
  input: Partial<ExperienceInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await saveChanges(experiences, id, readChanges(experienceInsertSchema, input));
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

export async function updateSkill(id: number, input: Partial<SkillInput>): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await saveChanges(skills, id, readChanges(skillInsertSchema, input));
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

export async function updateService(
  id: number,
  input: Partial<ServiceInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await saveChanges(services, id, readChanges(serviceInsertSchema, input));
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

export async function updateSocialLink(
  id: number,
  input: Partial<SocialLinkInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await saveChanges(socialLinks, id, readChanges(socialLinkInsertSchema, input));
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
  input: Partial<FundingLinkInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const data = readChanges(fundingLinkInsertSchema, input);
    await db.transaction(async (tx) => {
      if (data.primary) await tx.update(fundingLinks).set({ primary: false });
      await saveChanges(fundingLinks, id, data, tx);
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

export async function updateFaq(id: number, input: Partial<FaqInput>): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await saveChanges(faqs, id, readChanges(faqInsertSchema, input));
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

export async function updateTagline(
  id: string,
  input: Partial<TaglineInput>,
): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    await saveChanges(taglines, id, readChanges(taglineInsertSchema, input));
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
