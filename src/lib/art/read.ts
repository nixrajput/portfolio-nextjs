// Server only: it reads the drawings in public/art. next.config.js ships them with the functions.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  ART_KINDS,
  apart,
  artOf,
  fillIn,
  kindOf,
  nameIn,
  type ArtKind,
  type ArtSource,
} from "./kind";

const ART = join(process.cwd(), "public", "art");

/** The names of the drawings that projects.art can hold. */
export async function artList(): Promise<string[]> {
  const files = await readdir(ART);
  return files
    .filter((file) => file.endsWith(".svg"))
    .map((file) => file.slice(0, -4))
    .sort();
}

const read = (file: string) => readFile(join(ART, file), "utf-8");

async function drawing(p: ArtSource): Promise<string | null> {
  if (p.artSvg) return p.artSvg;
  // Only a name from the list reaches the disk.
  const art = artOf(p, await artList());
  if (art) return read(`${art}.svg`);
  const kind = kindOf(p);
  if (!kind) return null;
  return fillIn(await read(`kinds/${kind}.svg`), nameIn(kind, p), p.language);
}

export type Drawings = { arts: Record<string, string>; kinds: Record<ArtKind, string> };

/** Every drawing, for the picker of the admin panel. Those by kind still wait for fillIn. */
export async function allDrawings(): Promise<Drawings> {
  const load = (names: readonly string[], folder = "") =>
    Promise.all(names.map(async (name) => [name, await read(`${folder}${name}.svg`)] as const));
  return {
    arts: Object.fromEntries(await load(await artList())),
    kinds: Object.fromEntries(await load(ART_KINDS, "kinds/")) as Drawings["kinds"],
  };
}

/**
 * The SVG of a project: the uploaded one, else the picked one, else the one of its picked kind, else
 * the one named after the repository, else the one of a guessed kind. Null when the project has a
 * cover, which wins over every drawing, or when only the plain tile is left.
 * The mark goes before every id. It starts with a letter. Give a second copy on one page its own.
 */
export async function artMarkup(
  p: ArtSource,
  mark = `r_${p.repo.replace(/\W/g, "_")}-`,
): Promise<string | null> {
  if (p.coverImage) return null;
  const svg = await drawing(p);
  return svg && mark ? apart(svg, mark) : svg;
}
