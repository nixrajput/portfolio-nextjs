// @vitest-environment node
// cspell:words keepwake reactjs timeago zzshop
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
    ["ecommerce-mern", "Ecommerce MERN"],
    ["ecommerce-api-nodejs", "Ecommerce API Node.js"],
    ["bus-reservation-system-cpp", "Bus Reservation System C++"],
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
    expect(tags(["nextjs", "rest-api", "macos", "image-upload", "model-context-protocol"])).toEqual(
      ["Next.js", "REST API", "macOS", "Image upload", "Model Context Protocol"],
    );
  });

  it("leaves out the language, what the name says, and doubles", () => {
    const topics = ["cpp", "shop", "zz-shop", "zzshop", "postgres", "postgresql", "oop"];
    expect(tags(topics, { language: "C++" })).toEqual(["PostgreSQL", "OOP"]);
  });

  it("knows other spellings of the words in the name", () => {
    const reactjs = { ...repo("zz-reactjs"), topics: ["react", "react-native", "redux"] };
    expect(suggestTags(reactjs)).toEqual(["React native", "Redux"]);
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
