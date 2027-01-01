import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { githubCache, projects as projectsTable, type Project } from "@/db/schema";
import { getCachedRepoData, readCachedRepo, type CachedRepoStats } from "@/lib/github-cache";
import { projectInsertSchema, type GithubRepo } from "@/lib/schemas";
import type { Picture } from "@/lib/art/kind";
import { artMarkup } from "@/lib/art/read";

export type MergedProject = Project & {
  stars: number | null;
  forks: number | null;
  language: string | null;
  description: string | null;
  homepage: string | null;
  htmlUrl: string | null;
  readmeExcerpt: string | null;
};

/** A project as a card gets it: the picture is made, and the uploaded drawing text stays behind. */
export type ProjectView = Omit<MergedProject, "artSvg"> & { picture: Picture };

/** Server only. Only a top pick carries its drawing. Quick view loads any other from /art/<repo>. */
export async function viewOf({ artSvg, ...project }: MergedProject): Promise<ProjectView> {
  const svg = await artMarkup({ ...project, artSvg }, `p${project.id}-`);
  const picture: Picture = project.coverImage
    ? { type: "cover", src: project.coverImage }
    : !svg
      ? { type: "plain" }
      : project.featured
        ? { type: "svg", svg }
        : { type: "later" };
  return { ...project, picture };
}

/** Pure: merge curation rows with live repos, drop hidden, sort featured-first. */
export function mergeProjects(
  curation: Project[],
  repos: GithubRepo[],
  readmeExcerpts: Map<string, string | null> = new Map(),
): MergedProject[] {
  const byName = new Map(repos.map((r) => [r.name.toLowerCase(), r]));

  const merged: MergedProject[] = curation
    .filter((c) => !c.hidden)
    .map((c) => {
      const live = byName.get(c.repo.toLowerCase());
      const language = live ? live.language : null;
      return {
        ...c,
        // The language is rendered as its own chip, so a tag repeating it is a visible
        // duplicate ("Dart Dart" on three cards). Curation data legitimately lists the
        // language among tags, so drop it here rather than editing every row.
        tags: c.tags.filter((t) => t.toLowerCase() !== (language ?? "").toLowerCase()),
        stars: live ? live.stargazers_count : null,
        forks: live ? live.forks_count : null,
        language,
        description: c.customBlurb ?? (live ? live.description : null),
        homepage: live ? live.homepage : null,
        htmlUrl: live ? live.html_url : null,
        readmeExcerpt: readmeExcerpts.get(c.repo.toLowerCase()) ?? null,
      };
    });

  return merged.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    return (b.stars ?? 0) - (a.stars ?? 0);
  });
}

export const OWNER = "nixrajput";
const slugOf = (c: Project) => `${OWNER}/${c.repo}`;

/** Puts the cached GitHub data on the curation rows. */
function withStats(curation: Project[], cacheMap: Map<string, CachedRepoStats>): MergedProject[] {
  // Build GithubRepo-shaped objects from cache so mergeProjects stays unchanged
  // A repo without data is left out, so it gets no counts in place of 0 and 0.
  const repos: GithubRepo[] = curation.flatMap((c) => {
    const slug = slugOf(c);
    const stats = cacheMap.get(slug);
    if (!stats || stats.stars === null) return [];
    return {
      name: c.repo,
      full_name: slug,
      html_url: stats.htmlUrl ?? `https://github.com/${slug}`,
      description: stats.description,
      homepage: stats.homepage,
      language: stats.language,
      stargazers_count: stats.stars,
      forks_count: stats.forks ?? 0,
      open_issues_count: 0,
      topics: [],
      fork: false,
      archived: false,
      pushed_at: new Date().toISOString(),
    };
  });

  const readmeExcerpts = new Map(
    curation.map((c) => [c.repo.toLowerCase(), cacheMap.get(slugOf(c))?.readmeExcerpt ?? null]),
  );

  return mergeProjects(curation, repos, readmeExcerpts);
}

/** Async wrapper: read DB curation + cached GitHub stats, then merge.
 *  Cache is 24h-TTL; stale/missing rows are refreshed from GitHub.
 *  GitHub failures fall back to existing cache so the section always renders. */
export async function getProjects(): Promise<MergedProject[]> {
  const all = await db.select().from(projectsTable);
  // Hidden rows never render, so fetching stats and a README for them buys nothing and costs
  // two GitHub calls plus a cache row each.
  const curation = all.filter((c) => !c.hidden);

  return withStats(curation, await getCachedRepoData(curation.map(slugOf)));
}

/**
 * One visible project, from what the database holds. It never asks GitHub, so an address that
 * anyone can call may use it. The home page keeps the cache fresh.
 */
export async function getStoredProject(repo: string): Promise<MergedProject | null> {
  if (!projectInsertSchema.shape.repo.safeParse(repo).success) return null;
  const [row] = await db
    .select()
    .from(projectsTable)
    .where(and(eq(projectsTable.repo, repo), eq(projectsTable.hidden, false)));
  if (!row) return null;
  const slug = slugOf(row);
  return withStats([row], new Map([[slug, await readCachedRepo(slug)]]))[0]!;
}

/** For the admin panel: every project, the hidden ones too, with what the database holds. */
export async function getStoredProjects(): Promise<MergedProject[]> {
  const [all, stats] = await Promise.all([
    db.select().from(projectsTable),
    db.select().from(githubCache),
  ]);
  const hidden = new Set(all.filter((p) => p.hidden).map((p) => p.id));
  // mergeProjects leaves hidden rows out, so the flag comes back after it.
  return withStats(
    all.map((p) => ({ ...p, hidden: false })),
    new Map(stats.map((row) => [`${OWNER}/${row.repo}`, { ...row, htmlUrl: null }])),
  ).map((p) => ({ ...p, hidden: hidden.has(p.id) }));
}
