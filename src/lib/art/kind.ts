// No import here: client components use this module, and zod must not come with it.
export const ART_KINDS = [
  "cli",
  "package",
  "mobile",
  "web",
  "api",
  "desktop",
  "database",
  "card",
] as const;

export type ArtKind = (typeof ART_KINDS)[number];

/** The fields of a project that decide its picture. A MergedProject has all of them. */
export type ArtSource = {
  repo: string;
  title: string;
  language: string | null;
  description: string | null;
  tags: string[];
  homepage: string | null;
  coverImage: string | null;
  kind: string | null;
  art: string | null;
  artSvg: string | null;
};

/** What the picture box of a project shows. "later" is a drawing that /art/<repo> still has to give. */
export type Picture =
  | { type: "cover"; src: string }
  | { type: "svg"; svg: string }
  | { type: "later" }
  | { type: "plain" };

/** These drawings say the name of the repo. The others say the title. */
const NAMED_BY_REPO: ArtKind[] = ["cli", "package", "api", "database"];

/** The words that a drawing by kind shows as the name of the project. */
export const nameIn = (kind: ArtKind, p: { repo: string; title: string }) =>
  NAMED_BY_REPO.includes(kind) ? p.repo : p.title;

/**
 * The name of the file in public/art that a project shows, out of "names": the picked one, else the
 * one named after the repository. A picked kind wins over the latter.
 */
export const artOf = (p: Pick<ArtSource, "repo" | "art" | "kind">, names: string[]) =>
  [p.art, p.kind === null ? p.repo : null].find((name) => name && names.includes(name)) ?? null;

/** The picked kind, or else a guess from the project's own words. Null gives the plain tile. */
export function kindOf(p: ArtSource): ArtKind | null {
  if (p.kind !== null) return ART_KINDS.find((kind) => kind === p.kind) ?? null;
  const words = [p.title, p.repo, p.description, ...p.tags].join(" ").toLowerCase();
  const is = (pattern: RegExp) => pattern.test(words);
  const home = p.homepage ?? "";
  if (is(/profile (readme|card)|readme (stats|card)|\bbadges?\b/)) return "card";
  if (is(/back up|backup|migrat|sync .*(database|sql)/)) return "database";
  if (is(/\b(rest|graphql|http) api\b|\bapi for\b/)) return "api";
  if (is(/desktop|tkinter|swing|electron|tauri/)) return "desktop";
  if (is(/for android|android app|ios app/)) return "mobile";
  if (
    is(/package|library|\bsdk\b|\bfor dart and flutter|carousel|matchers|storage for/) ||
    /pub\.dev|npmjs|pypi|rubygems/.test(home)
  )
    return "package";
  if (is(/android|\bios\b|mobile|flutter|swiftui|kotlin/)) return "mobile";
  if (
    is(/command line|\bcli\b|console app|terminal/) ||
    p.language === "Shell" ||
    /crates\.io/.test(home)
  )
    return "cli";
  if (home || is(/web|site|app|shop|dashboard|next\.js|react/)) return "web";
  return null;
}

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Puts name and language into a drawing by kind. A text with "data-room" gets smaller until the
 * word fits, and is cut only below 11 px.
 */
export function fillIn(svg: string, name: string, language: string | null): string {
  const words: Record<string, string> = { name, language: language ?? "" };
  const kept = language ? svg : svg.replace(/<g data-if="language">.*?<\/g>/g, "");
  return kept.replace(
    /<text([^>]*?) style="font-size:([\d.]+)px" data-room="(\d+)"([^>]*)>\{\{(\w+)\}\}/g,
    (_, before, size, room, after, key) => {
      let word = words[key]!;
      let fits = Math.min(Number(size), Number(room) / (word.length * 0.61));
      if (fits < 11) {
        fits = 11;
        word = `${[...word].slice(0, Math.floor(Number(room) / (fits * 0.61)) - 1).join("")}…`;
      }
      return `<text${before} style="font-size:${fits.toFixed(1)}px"${after}>${escape(word)}`;
    },
  );
}

/** A second copy of a drawing on one page needs its own ids. The mark goes before each of them. */
export function apart(svg: string, mark: string): string {
  // Tags and style blocks only: the text that a drawing shows stays as it is.
  return svg.replace(/<style[^>]*>[^]*?<\/style>|<[^>]*>/g, (part) => {
    // In a style, "#name" before a "{" is a selector. A colour stands before a "}".
    const own = part.startsWith("<style") ? part.replace(/#(?=[\w-]+[^{}]*\{)/g, `#${mark}`) : part;
    return own.replace(/(\sid="|href="#|url\(["']?#)/g, `$1${mark}`);
  });
}
