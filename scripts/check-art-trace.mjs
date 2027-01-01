// Run after "pnpm build". A function on Vercel has only the files that its trace lists, so a
// missing drawing would show in production alone.
import { readFileSync } from "node:fs";

const ROUTES = [
  "page",
  "art/[repo]/route",
  "admin/projects/page",
  "admin/projects/[repo]/page",
  "api/admin/github-repos/route",
];
const FILES = ["public/art/siphon.svg", "public/art/kinds/cli.svg"];

const missing = ROUTES.flatMap((route) => {
  const { files } = JSON.parse(readFileSync(`.next/server/app/${route}.js.nft.json`, "utf-8"));
  return FILES.filter((file) => !files.some((path) => path.endsWith(file))).map(
    (file) => `${route}: ${file}`,
  );
});

if (missing.length) {
  console.error(`Not in the build trace:\n${missing.join("\n")}`);
  process.exit(1);
}
console.log(`The drawings are in the trace of ${ROUTES.length} routes.`);
