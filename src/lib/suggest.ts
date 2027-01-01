import { kindOf } from "@/lib/art/kind";
import { TAGS_MAX } from "@/lib/limits";
import type { GithubRepo } from "@/lib/schemas";

type Repo = Pick<GithubRepo, "name" | "description" | "homepage" | "language" | "topics">;

// cspell:words fsrs nixlab reactjs timeago wakatime webrtc
/** Words, and whole topics, that are not written with a capital first letter alone. */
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
    fsrs: "FSRS",
    getx: "GetX",
    github: "GitHub",
    graphql: "GraphQL",
    gui: "GUI",
    html: "HTML",
    i18n: "i18n",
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
    tailwindcss: "Tailwind CSS",
    typescript: "TypeScript",
    wakatime: "WakaTime",
    webrtc: "WebRTC",
    "github-actions": "GitHub Actions",
    "java-swing": "Java Swing",
    "model-context-protocol": "Model Context Protocol",
    "redux-toolkit": "Redux Toolkit",
    "self-hosted": "Self-hosted",
  }),
);

const wordsOf = (name: string) => name.split(/[-_]+/).filter(Boolean);
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
const known = (word: string) => KNOWN.get(word.toLowerCase());
const plain = (word: string) => (known(word) ?? word).toLowerCase();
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

export function suggestTitle(repo: Repo): string {
  const words = wordsOf(repo.name);
  if (words.length < 2 || isPackage(repo)) return repo.name;
  return words.map((word) => known(word) ?? capital(word)).join(" ");
}

const tagOf = (topic: string) => {
  const words = wordsOf(topic).map((word) => known(word) ?? word);
  return known(topic) ?? (known(words[0]!) ? words.join(" ") : capital(words.join(" ")));
};

/** Tags from the topics of GitHub, without the language and without what the name already says. */
export function suggestTags({ name, language, topics }: Repo): string[] {
  const own = wordsOf(name).map(plain);
  // "timeago" repeats "get_time_ago" too. A short one could stand in any name, like "go" in "ago".
  const repeats = (topic: string) =>
    wordsOf(topic).every((word) => own.includes(plain(word))) ||
    (topic.length > 5 && flat(name).includes(flat(topic)));
  const tags = topics.filter((topic) => !repeats(topic)).map(tagOf);
  return [...new Set(tags)]
    .filter((tag) => tag.toLowerCase() !== language?.toLowerCase())
    .slice(0, TAGS_MAX);
}
