import { kindOf } from "@/lib/art/kind";
import { TAGS_MAX } from "@/lib/limits";
import type { GithubRepo } from "@/lib/schemas";

type Repo = Pick<GithubRepo, "name" | "description" | "homepage" | "language" | "topics">;

// cspell:words caffeinate caffe fsrs fumadocs nixlab reactjs timeago wakatime webrtc
/** Words, and whole topics, that need more than a capital first letter, or another word. */
const KNOWN = new Map(
  Object.entries({
    ai: "AI",
    api: "API",
    apt: "APT",
    bloc: "BLoC",
    cdn: "CDN",
    cli: "CLI",
    cpp: "C++",
    css: "CSS",
    datetime: "DateTime",
    ecommerce: "E-commerce",
    fsrs: "Spaced repetition",
    getx: "GetX",
    github: "GitHub",
    graphql: "GraphQL",
    gui: "GUI",
    html: "HTML",
    i18n: "Localization",
    ios: "iOS",
    javascript: "JavaScript",
    jwt: "JWT",
    macos: "macOS",
    mariadb: "MariaDB",
    mcp: "MCP",
    mdx: "MDX",
    mern: "MERN",
    mongodb: "MongoDB",
    mysql: "MySQL",
    nextjs: "Next.js",
    nixlab: "NixLab",
    nodejs: "Node.js",
    oop: "OOP",
    opencv: "OpenCV",
    orm: "ORM",
    php: "PHP",
    postgres: "PostgreSQL",
    postgresql: "PostgreSQL",
    reactjs: "React",
    rest: "REST",
    sdk: "SDK",
    sql: "SQL",
    sqlite: "SQLite",
    svg: "SVG",
    swing: "Java Swing",
    tailwindcss: "Tailwind CSS",
    typescript: "TypeScript",
    wakatime: "WakaTime",
    webrtc: "WebRTC",
    "agora-sdk": "Agora",
    "analytics-dashboard": "Dashboard",
    "carousel-slider": "Slider",
    "community-health-files": "Community health",
    "console-application": "Console app",
    "database-backup": "Backup",
    "desktop-application": "Desktop app",
    "docs-site": "Documentation",
    "flutter-bloc": "BLoC",
    "github-actions": "GitHub Actions",
    "github-graphql": "GraphQL",
    "java-swing": "Java Swing",
    "mcp-server": "MCP",
    "mern-stack": "MERN",
    "model-context-protocol": "MCP",
    "oracle-database": "Oracle",
    "redux-toolkit": "Redux",
    "self-hosted": "Self-hosted",
    "tkinter-gui": "Tkinter",
    "vercel-ai-sdk": "AI SDK",
  }),
);

/** Languages and frameworks. At the end of a name they leave the title and become a tag. */
const STACK = [
  ...["C++", "Dart", "Go", "Java", "JavaScript", "PHP", "Python", "Ruby", "Rust", "TypeScript"],
  ...["Deno", "Express", "Flutter", "MERN", "Next.js", "Node.js", "React", "Java Swing", "Tkinter"],
];
/** The tags that come first: what a project is made with, and where it runs. */
const TECH = new Set([
  ...STACK,
  ...["AI SDK", "Agora", "BLoC", "CLI", "Caffe", "Drizzle ORM", "Fumadocs", "GetX"],
  ...["GitHub Actions", "GitHub API", "GraphQL", "Hive", "MCP", "MariaDB", "MongoDB", "Mongoose"],
  ...["MySQL", "OpenCV", "Oracle", "PostgreSQL", "Prisma", "Redis", "Redux", "SQLite", "SVG"],
  ...["Stripe", "Tailwind CSS", "Vercel", "Vitest", "WakaTime", "WebRTC"],
  ...["Android", "Debian", "Linux", "Ubuntu", "Windows", "iOS", "macOS"],
]);
/** Topics for search engines. They only fill a short list. */
const BROAD = new Set([
  ...[
    "caffeinate",
    "company-website",
    "developer-portfolio",
    "developer-tools",
    "ecommerce-website",
    "education",
  ],
  ...["flutter-app", "flutter-widget", "github-profile", "github-readme", "github-template"],
  ...["learning", "media", "online-store", "portfolio", "portfolio-template", "portfolio-website"],
  ...["profile-readme", "readme-profile", "readme-stats", "repository-template", "template"],
  ...["social-network", "student-management-system", "website"],
]);
/** With fewer tags than this, broad ones help. */
const FEW = 3;

const wordsOf = (name: string) => name.split(/[-_]+/).filter(Boolean);
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
const known = (word: string) => KNOWN.get(word.toLowerCase());
const shown = (word: string) => known(word) ?? capital(word);
const flat = (text: string) => text.toLowerCase().replace(/[-_]/g, "");

/** A package keeps its name, because people install it by that name. */
const isPackage = ({ name, topics, ...rest }: Repo) =>
  !topics.includes("documentation") &&
  kindOf({
    ...rest,
    repo: name,
    title: "",
    tags: topics,
    coverImage: null,
    kind: null,
    art: null,
    artSvg: null,
  }) === "package";

/** The title, and the technologies at the end of the name that it leaves out. */
function partsOf(repo: Repo): { title: string; left: string[] } {
  const words = wordsOf(repo.name);
  if (words.length < 2 || isPackage(repo)) return { title: repo.name, left: [] };
  const title = words.map(shown);
  const left: string[] = [];
  while (title.length > 1 && STACK.includes(title.at(-1)!)) left.unshift(title.pop()!);
  return { title: title.join(" "), left };
}

export const suggestTitle = (repo: Repo) => partsOf(repo).title;

const tagOf = (topic: string) => {
  const words = wordsOf(topic).map((word) => known(word) ?? word);
  return known(topic) ?? (known(words[0]!) ? words.join(" ") : capital(words.join(" ")));
};

/** Tags from the topics of GitHub: technologies first, without the language and what the name says. */
export function suggestTags(repo: Repo): string[] {
  const { name, language, topics } = repo;
  const own = [...wordsOf(name).map(shown), "API", "SDK"];
  // "timeago" repeats "get_time_ago" too. A short one could stand in any name, like "go" in "ago".
  const repeats = (topic: string) =>
    wordsOf(topic).every((word) => own.includes(shown(word))) ||
    (topic.length > 5 && flat(name).includes(flat(topic)));

  const tech = topics.map(tagOf).filter((tag) => TECH.has(tag));
  const others = topics.filter((topic) => !TECH.has(tagOf(topic)) && !repeats(topic));
  const pick = (broad: boolean) => others.filter((t) => BROAD.has(t) === broad).map(tagOf);
  const different = (tags: string[]) =>
    [...new Set(tags)].filter((tag) => tag.toLowerCase() !== language?.toLowerCase());

  const good = different([...partsOf(repo).left, ...tech, ...pick(false)]);
  return good.length < FEW
    ? different([...good, ...pick(true)]).slice(0, FEW)
    : good.slice(0, TAGS_MAX);
}
