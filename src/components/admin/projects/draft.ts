import { apart, artOf, fillIn, kindOf, nameIn, type ArtKind, type Picture } from "@/lib/art/kind";
import type { Drawings } from "@/lib/art/read";
import type { AdminProject } from "@/lib/admin-projects";
import { REPO_NAME } from "@/lib/limits";
import type { ProjectView } from "@/lib/projects";
import type { ProjectInput } from "@/lib/schemas";

/** What the editor holds. The texts are as he typed them. */
export type Draft = {
  repo: string;
  title: string;
  customBlurb: string;
  tags: string[];
  kind: ArtKind | null;
  coverImage: string | null;
  art: string | null;
  /** The answer of the upload. Left out: the drawing in the database stands, and never travels. */
  artSvg?: string | null;
  screenshots: string[];
  order: string;
  featured: boolean;
  hidden: boolean;
};

export const draftOf = (p: AdminProject): Draft => ({
  repo: p.repo,
  title: p.title,
  customBlurb: p.customBlurb ?? "",
  tags: p.tags,
  kind: p.kind as ArtKind | null,
  coverImage: p.coverImage,
  art: p.art,
  artSvg: p.uploaded ? undefined : null,
  screenshots: p.screenshots,
  order: String(p.order),
  featured: p.featured,
  hidden: p.hidden,
});

export const blank = (order: number): Draft => ({
  repo: "",
  title: "",
  customBlurb: "",
  tags: [],
  kind: null,
  coverImage: null,
  art: null,
  artSvg: null,
  screenshots: [],
  order: String(order),
  featured: false,
  hidden: false,
});

const inputOf = (d: Draft): ProjectInput => ({
  ...d,
  repo: d.repo.trim(),
  title: d.title.trim(),
  customBlurb: d.customBlurb.trim() || null,
  order: Number(d.order),
});

const PICTURE = ["coverImage", "art", "artSvg"] as const;

/** Only what he changed, so that a change made elsewhere stays. The picture fields go together. */
export function changesOf(draft: Draft, base: Draft | null): Partial<ProjectInput> {
  const input = inputOf(draft);
  if (!base) return input;
  const old = inputOf(base);
  const same = (key: keyof ProjectInput) => JSON.stringify(input[key]) === JSON.stringify(old[key]);
  const picked = !PICTURE.every(same);
  return Object.fromEntries(
    Object.entries(input).filter(([key]) => {
      const name = key as keyof ProjectInput;
      return !same(name) || (picked && (PICTURE as readonly string[]).includes(name));
    }),
  );
}

export type Errors = Partial<Record<keyof Draft | "picture", string>>;

/** What is not right yet, by field. "others" are the other projects. */
export function errorsOf(d: Draft, others: { repo: string }[]): Errors {
  const errors: Errors = {};
  const repo = d.repo.trim();
  if (!repo) errors.repo = "Enter the name of the repository.";
  else if (!REPO_NAME.test(repo)) errors.repo = "Use only the name of the repository, like siphon.";
  // The address of the page that adds a project.
  else if (repo === "new") errors.repo = "The panel can't show a project with this name.";
  else if (others.some((p) => p.repo.toLowerCase() === repo.toLowerCase()))
    errors.repo = "Another project already uses this repository.";
  if (!d.title.trim()) errors.title = "Enter a title.";
  if (!/^\d{1,6}$/.test(d.order.trim())) errors.order = "Enter a whole number, 0 or more.";
  return errors;
}

/** Tags that a text adds: split at commas, without empty ones and without repeats. */
export function addTags(tags: string[], text: string): string[] {
  const all = [...tags];
  for (const tag of text.split(",").map((t) => t.trim()))
    if (tag && !all.some((t) => t.toLowerCase() === tag.toLowerCase())) all.push(tag);
  return all;
}

/** The project as the card of the site takes it: the language is not repeated in the tags. */
export const cardOf = <T extends ProjectView>(p: T): T => ({
  ...p,
  tags: p.tags.filter((tag) => tag.toLowerCase() !== p.language?.toLowerCase()),
});

/** The drawing of a kind with the words of this project. "mark" keeps two copies on a page apart. */
export function kindPicture(
  kind: ArtKind,
  p: { repo: string; title: string; language: string | null },
  kinds: Drawings["kinds"],
  mark: string,
): Picture {
  const words = { repo: p.repo || "project", title: p.title || "Project title" };
  return { type: "svg", svg: apart(fillIn(kinds[kind], nameIn(kind, words), p.language), mark) };
}

/** The project with the draft on it, as the site will show it. Picture order: see artMarkup. */
export function viewOfDraft(
  draft: Draft,
  project: AdminProject | null,
  { arts, kinds }: Drawings,
  mark: string,
): ProjectView {
  const input = inputOf(draft);
  const stored = project?.picture.type === "svg" ? project.picture.svg : null;
  const known = {
    language: project?.language ?? null,
    homepage: project?.homepage ?? null,
    stars: project?.stars ?? null,
    forks: project?.forks ?? null,
    description: input.customBlurb ?? project?.about ?? null,
  };
  const source = { ...input, ...known, kind: draft.kind, art: draft.art, artSvg: null };
  const art = artOf(source, Object.keys(arts));
  const svg = draft.artSvg === undefined ? stored : draft.artSvg || (art && arts[art]);
  const kind = kindOf({ ...source, coverImage: null });
  const picture: Picture = draft.coverImage
    ? { type: "cover", src: draft.coverImage }
    : svg
      ? { type: "svg", svg: apart(svg, mark) }
      : kind
        ? kindPicture(kind, source, kinds, mark)
        : { type: "plain" };
  return cardOf({
    ...input,
    ...known,
    id: project?.id ?? 0,
    title: input.title || "Project title",
    description: known.description ?? "The description from GitHub appears here.",
    customBlurb: input.customBlurb ?? null,
    kind: draft.kind,
    coverImage: draft.coverImage,
    art: draft.art,
    htmlUrl: null,
    readmeExcerpt: null,
    picture,
  });
}
