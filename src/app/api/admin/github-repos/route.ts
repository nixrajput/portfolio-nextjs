import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/db/client";
import { projects } from "@/db/schema";
import { artList } from "@/lib/art/read";
import { listUserRepos } from "@/lib/github";
import { REPO_NAME } from "@/lib/limits";
import { OWNER } from "@/lib/projects";
import type { GithubRepo } from "@/lib/schemas";
import { suggestTags, suggestTitle } from "@/lib/suggest";

export type Offer = {
  repo: string;
  language: string | null;
  description: string | null;
  title: string;
  tags: string[];
  /** It has a drawing of its own in public/art. */
  drawn: boolean;
};
export type GithubOffers = {
  /** What can be added, the most recently changed first. */
  repos: Offer[];
  /** Projects without tags, with what GitHub has for them. */
  untagged: { repo: string; tags: string[] }[];
};

/** Admin-only: the public repositories that are no projects yet, for "Add from GitHub". */
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let all: GithubRepo[];
  try {
    // A token of the owner may see private ones, so only the mark "private: false" counts.
    all = (await listUserRepos(OWNER)).filter((r) => r.private === false);
  } catch (error) {
    console.error("The list of repositories failed:", error);
    return NextResponse.json({ error: "GitHub did not answer" }, { status: 502 });
  }

  const [rows, arts] = await Promise.all([
    db.select({ repo: projects.repo, tags: projects.tags }).from(projects),
    artList(),
  ]);
  const taken = new Set(rows.map((p) => p.repo.toLowerCase()));
  const byName = new Map(all.map((r) => [r.name.toLowerCase(), r]));
  // "new" is the address of the page that adds a project.
  const fits = (r: GithubRepo) =>
    !r.fork && !r.archived && !taken.has(r.name.toLowerCase()) && REPO_NAME.test(r.name);

  const answer: GithubOffers = {
    repos: all
      .filter((r) => fits(r) && r.name !== "new")
      .map((r) => ({
        repo: r.name,
        language: r.language,
        description: r.description,
        title: suggestTitle(r),
        tags: suggestTags(r),
        drawn: arts.includes(r.name),
      })),
    untagged: rows.flatMap(({ repo, tags }) => {
      const live = tags.length ? undefined : byName.get(repo.toLowerCase());
      const found = live ? suggestTags(live) : [];
      return found.length ? { repo, tags: found } : [];
    }),
  };
  return NextResponse.json(answer);
}
