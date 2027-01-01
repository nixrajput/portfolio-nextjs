import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { githubCache, projects } from "@/db/schema";
import { artOf } from "@/lib/art/kind";
import { artList, artMarkup } from "@/lib/art/read";
import type { ProjectView } from "@/lib/projects";

/** A project as the admin panel gets it. The text of an uploaded drawing comes only as its picture. */
export type AdminProject = ProjectView & {
  /** The description on GitHub, also when his own text stands in its place. */
  about: string | null;
  uploaded: boolean;
  /** It has a cover, an uploaded drawing or one of our arts, so no kind decides. */
  own: boolean;
};

/** Every project, hidden ones too, in order. It never asks GitHub. Call it after requireAdminPage. */
export async function getAdminProjects(): Promise<AdminProject[]> {
  const arts = await artList();
  const rows = await db
    .select()
    .from(projects)
    .leftJoin(githubCache, eq(githubCache.repo, projects.repo))
    .orderBy(asc(projects.order), asc(projects.id));

  return Promise.all(
    rows.map(async ({ projects: { artSvg, ...project }, github_cache: cache }) => {
      const about = cache?.description ?? null;
      const known = {
        ...project,
        stars: cache?.stars ?? null,
        forks: cache?.forks ?? null,
        language: cache?.language ?? null,
        homepage: cache?.homepage ?? null,
        description: project.customBlurb ?? about,
      };
      const svg = await artMarkup({ ...known, artSvg }, `p${project.id}-`);
      return {
        ...known,
        htmlUrl: null,
        readmeExcerpt: null,
        about,
        uploaded: !!artSvg,
        own: !!(project.coverImage || artSvg || artOf(project, arts)),
        picture: project.coverImage
          ? { type: "cover", src: project.coverImage }
          : svg
            ? { type: "svg", svg }
            : { type: "plain" },
      };
    }),
  );
}
