// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const build: string = JSON.parse(readFileSync("package.json", "utf8")).scripts["vercel-build"];
const ignore: string = JSON.parse(readFileSync("vercel.json", "utf8")).ignoreCommand ?? "";

const dir = mkdtempSync(join(tmpdir(), "vercel-build-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// A git hook sets GIT_DIR. With it, the commits below would land in the real repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
) as NodeJS.ProcessEnv;

const MASTER = "https://github.com/nixrajput/portfolio-nextjs.git";

/** Git reads "from" in place of the repository on GitHub. */
const run = (command: string, VERCEL_ENV: string, cwd = dir, from = "", bin = "") =>
  spawnSync("sh", ["-c", command.replace("scripts/", `${process.cwd()}/scripts/`)], {
    cwd,
    encoding: "utf8",
    env: {
      ...env,
      VERCEL_ENV,
      PATH: `${bin}:${env.PATH}`,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: `url.${from}.insteadOf`,
      GIT_CONFIG_VALUE_0: MASTER,
    },
  });

const master = join(dir, "master");
const nowhere = join(dir, "nowhere");
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=zz", "-c", "user.email=zz@example.test", ...args], {
    cwd,
    env,
    stdio: "pipe",
  });
const commit = (cwd: string, file: string) => {
  writeFileSync(join(cwd, file), "select 1;");
  git(cwd, "add", ".");
  git(cwd, "commit", "-qm", file);
};

beforeAll(() => {
  mkdirSync(join(master, "drizzle"), { recursive: true });
  git(master, "init", "-q", "-b", "master");
  commit(master, "drizzle/0001.sql");
  for (const [name, file] of [
    ["with", "drizzle/0002.sql"],
    ["without", "page.tsx"],
  ]) {
    git(dir, "clone", "-q", master, name!);
    commit(join(dir, name!), file!);
  }
}, 30_000);

describe("vercel-build", () => {
  const tools = (migration: number) => {
    const bin = mkdtempSync(join(dir, "bin-"));
    for (const [name, code] of [
      ["drizzle-kit", migration],
      ["next", 0],
    ]) {
      const file = join(bin, `${name}`);
      writeFileSync(file, `#!/bin/sh\necho ${name} $1\nexit ${code}\n`);
      chmodSync(file, 0o755);
    }
    return bin;
  };
  const both = "drizzle-kit migrate\nnext build\n";

  it.each([
    ["production", "with", both],
    // A preview can have a database of its own, and it needs what master already has.
    ["preview", "without", both],
    ["preview", "with", "next build\n"],
    ["development", "without", "next build\n"],
  ])("%s of a branch %s a new migration", (name, clone, out) => {
    expect(run(build, name, join(dir, clone), master, tools(0)).stdout).toBe(out);
  });

  it("never migrates a preview when master cannot be read", () => {
    const { stdout } = run(build, "preview", join(dir, "without"), nowhere, tools(0));
    expect(stdout).toBe("next build\n");
  });

  // Else a production build would leave the migration out and say nothing.
  it("stops and names the variable when Vercel does not say what it builds", () => {
    const { status, stdout, stderr } = run(build, "", dir, master, tools(0));
    expect(status).not.toBe(0);
    expect(stdout).toBe("");
    expect(stderr).toContain("VERCEL_ENV");
  });

  it("does not build after a failed migration", () => {
    const { status, stdout } = run(build, "production", dir, master, tools(1));
    expect(status).not.toBe(0);
    expect(stdout).not.toContain("next");
  });
});

// Vercel skips the build at exit code 0 and builds at exit code 1.
describe("ignoreCommand", () => {
  it.each([
    ["skips a preview with a new migration", "preview", "with", master, 0],
    ["builds a preview without one", "preview", "without", master, 1],
    ["always builds production", "production", "with", master, 1],
    ["builds when master cannot be read", "preview", "with", nowhere, 1],
  ])("%s", (_, name, clone, from, code) => {
    expect(ignore).toContain(MASTER);
    expect(run(ignore, name, join(dir, clone), from).status).toBe(code);
  });
});
