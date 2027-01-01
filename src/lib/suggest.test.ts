// @vitest-environment node
// cspell:words keepwake nixlab reactjs timeago zzshop
import { describe, expect, it } from "vitest";
import { suggestTags, suggestTitle } from "./suggest";

const repo = (name: string, over: Partial<Parameters<typeof suggestTitle>[0]> = {}) => ({
  name,
  language: null,
  description: null,
  homepage: null,
  topics: [],
  ...over,
});

describe("suggestTitle", () => {
  it.each([
    ["keepwake", "keepwake"],
    ["LearnBook", "LearnBook"],
    [".github", ".github"],
    ["repo-template", "Repo Template"],
    ["ecommerce-mern", "E-commerce"],
    ["ecommerce-api-nodejs", "E-commerce API"],
    ["bus-reservation-system-cpp", "Bus Reservation System"],
    ["social-media-app-flutter", "Social Media App"],
    ["portfolio-nextjs", "Portfolio"],
    ["nixlab-web-nextjs", "NixLab Web"],
    ["zz-nextjs-flutter", "Zz"],
    // Something else has to stay, and a word in the middle does.
    ["nextjs-flutter", "Next.js"],
    ["flutter-examples", "Flutter Examples"],
    ["github-cli", "GitHub CLI"],
    ["github_readme--stats", "GitHub Readme Stats"],
  ])("%s becomes %s", (name, title) => expect(suggestTitle(repo(name))).toBe(title));

  it("a package keeps its name, its documentation does not", () => {
    const description = "Test MCP servers with Vitest: matchers and snapshots.";
    expect(suggestTitle(repo("mcp-vitest", { description }))).toBe("mcp-vitest");
    const docs = { description, topics: ["documentation"] };
    expect(suggestTitle(repo("mcp-vitest-docs", docs))).toBe("MCP Vitest Docs");
  });
});

describe("suggestTags", () => {
  const tags = (topics: string[], over = {}) => suggestTags(repo("zz-shop", { topics, ...over }));

  it("writes known words correctly and capitalises the others", () => {
    expect(tags(["nextjs", "macos", "rest-api", "image-upload"])).toEqual([
      "Next.js",
      "macOS",
      "REST API",
      "Image upload",
    ]);
  });

  it("puts technologies first, and what the title left out before all", () => {
    const app = repo("social-media-app-flutter", {
      language: "Dart",
      topics: ["social-media", "rest-api", "getx", "flutter", "dart"],
    });
    expect(suggestTags(app)).toEqual(["Flutter", "GetX", "REST API"]);
    // Also without a topic that says so.
    expect(suggestTags(repo("zz-shop-nextjs", { topics: ["payments"] }))).toEqual([
      "Next.js",
      "Payments",
    ]);
    const java = repo("college-java", { language: "Java", topics: ["mysql"] });
    expect(suggestTags(java)).toEqual(["MySQL"]);
  });

  it("keeps a technology that the name of a package holds", () => {
    const topics = ["testing", "mcp", "model-context-protocol", "vitest"];
    expect(suggestTags(repo("mcp-vitest", { topics }))).toEqual(["MCP", "Vitest", "Testing"]);
  });

  it("takes broad words only when there is little else", () => {
    expect(tags(["website", "redis", "online-store"])).toEqual([
      "Redis",
      "Website",
      "Online store",
    ]);
    expect(tags(["website", "redis", "payments", "search"])).toEqual([
      "Redis",
      "Payments",
      "Search",
    ]);
  });

  it("leaves out the language, what the name says, and doubles", () => {
    const topics = ["cpp", "shop", "zz-shop", "zzshop", "postgres", "postgresql", "oop"];
    expect(tags(topics, { language: "C++" })).toEqual(["PostgreSQL", "OOP"]);
  });

  it("knows other spellings of the words in the name", () => {
    const reactjs = { ...repo("zz-reactjs"), topics: ["redux", "react"] };
    expect(suggestTags(reactjs)).toEqual(["React", "Redux"]);
    const sdk = {
      ...repo("cloudinary-dart", { language: "Dart" }),
      topics: ["cloudinary-api", "cloudinary", "cdn"],
    };
    expect(suggestTags(sdk)).toEqual(["CDN"]);
    const ago = { ...repo("get_time_ago"), topics: ["timeago", "go", "macos-app", "self-hosted"] };
    expect(suggestTags(ago)).toEqual(["Go", "macOS app", "Self-hosted"]);
  });

  it("gives at most 5, and none without topics", () => {
    expect(tags(["a", "b", "c", "d", "e", "f"])).toEqual(["A", "B", "C", "D", "E"]);
    expect(tags([])).toEqual([]);
  });

  it("knows no word that only JavaScript knows", () => {
    expect(tags(["constructor", "to-string"])).toEqual(["Constructor", "To string"]);
  });
});
