// Route check against a running server; defaults to port 3000 (`pnpm start`).
// Asserts RESPONSE CONTENT, never a status code alone. The admin gate answers with a 307 or with a
// 200 that carries the redirect, and a 307 does not say which of the two checks sent it.
import { readdirSync } from "node:fs";
import { basename, sep } from "node:path";

const base = process.env.BASE_URL ?? "http://localhost:3000";

// Without this, a server that is not running fails as an undici stack trace that
// says nothing about what to do.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (...args) => {
  try {
    return await originalFetch(...args);
  } catch {
    console.error(`FAIL: nothing is listening at ${base}`);
    console.error("Start the site first:  pnpm start   (or BASE_URL=... pnpm check:routes)");
    process.exit(1);
  }
};

let failures = 0;

function fail(message) {
  console.error(`FAIL: ${message}`);
  failures++;
}

// Every PASS line goes through this so it cannot print next to a FAIL from its own
// assertions - a log that says both is worse than one that says nothing, because a
// reader trusts the reassuring line.
async function group(passMessage, fn) {
  const before = failures;
  const result = await fn();
  if (failures === before) console.log(`PASS: ${passMessage}`);
  return result;
}

/** Fetch a path and return { res, body }, failing the run on a non-200. */
async function get(path, init) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", ...init });
  const body = await res.text();
  if (res.status !== 200) fail(`${path} returned ${res.status}, expected 200`);
  return { res, body };
}

/** Assert a path serves 200 and its body contains every needle. */
async function expectContent(path, needles) {
  const { body } = await get(path);
  for (const needle of needles) {
    if (!body.includes(needle)) fail(`${path} is missing ${JSON.stringify(needle)}`);
  }
  return body;
}

// Anchored on SITE, never on section copy: every section sits behind a sectionVisibility
// toggle, so asserting on "Projects" would fail CI when someone legitimately hides it.
const home = await group("homepage serves its DB-independent identity copy", () =>
  expectContent("/", [
    "Nikhil Rajput",
    "<title>Nikhil Rajput - Software Engineer &amp; AI Lead</title>",
  ]),
);

// Discovered by reference, not by path - see the header note about static/chunks.
await group("stylesheets serve with content", async () => {
  const sheets = [...home.matchAll(/href="(\/_next\/[^"]+\.css)"/g)].map((m) => m[1]);
  if (sheets.length === 0) {
    fail("homepage references no stylesheet");
    return;
  }
  for (const sheet of sheets) {
    const res = await fetch(`${base}${sheet}`, { redirect: "manual" });
    const css = res.ok ? await res.text() : "";
    if (!res.ok || css.length === 0) {
      fail(`stylesheet ${sheet} returned ${res.status} with ${css.length} bytes`);
    }
  }
});

await group("login and testimonial-submission pages render", async () => {
  await expectContent("/login", ["Nikhil Rajput"]);
  await expectContent("/testimonials/new", ["Nikhil Rajput"]);
});

await group("robots, sitemap, manifest and llms routes serve valid content", async () => {
  // robots must keep disallowing /admin and still advertise the sitemap; a
  // generator refactor that drops either is invisible to a status check.
  await expectContent("/robots.txt", ["Disallow: /admin", "Sitemap:", "User-Agent: *"]);
  await expectContent("/sitemap.xml", ["<urlset", "<loc>"]);

  // Parsed rather than substring-matched: a manifest that serves 200 as broken JSON
  // is exactly the failure a PWA install surfaces and nothing else does.
  const { body } = await get("/manifest.webmanifest");
  try {
    const manifest = JSON.parse(body);
    if (!manifest.name) fail("manifest has no name");
    if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
      fail("manifest declares no icons");
    }
  } catch {
    fail("manifest is not valid JSON");
  }

  // llms-full must actually be the fuller document; if a refactor makes them
  // identical, the whole point of shipping two files is gone.
  const llms = await expectContent("/llms.txt", ["# Nikhil Rajput"]);
  const llmsFull = await expectContent("/llms-full.txt", ["# Nikhil Rajput"]);
  if (llmsFull.length <= llms.length) {
    fail(`llms-full.txt (${llmsFull.length}B) is not longer than llms.txt (${llms.length}B)`);
  }
});

// Content-type plus a size floor: for generated routes, a 200 serving a zero-byte or
// HTML-error body is the realistic regression. /apple-icon.png keeps its extension - a bare
// /apple-icon is a 404.
await group("icons and opengraph image serve real bytes of the right type", async () => {
  for (const [path, type, minBytes] of [
    ["/opengraph-image", "image/png", 10_000],
    ["/favicon.ico", "image/x-icon", 1_000],
    ["/icon.svg", "image/svg+xml", 200],
    ["/apple-icon.png", "image/png", 1_000],
  ]) {
    const res = await fetch(`${base}${path}`, { redirect: "manual" });
    const bytes = res.ok ? (await res.arrayBuffer()).byteLength : 0;
    const contentType = res.headers.get("content-type") ?? "";
    if (res.status !== 200) fail(`${path} returned ${res.status}`);
    else if (!contentType.startsWith(type)) fail(`${path} served ${contentType}, expected ${type}`);
    else if (bytes < minBytes) fail(`${path} served only ${bytes}B, expected >= ${minBytes}B`);
  }
});

// Next renders a page beside its layout, so a redirect in the layout alone still sends the page's
// data. Each gate that fires leaves one redirect row in the payload, whatever the page holds.
const adminDir = new URL("../src/app/admin/", import.meta.url);
// A folder like [repo] needs a value that has a page in every database. Each new one goes in here.
const SAMPLES = { "[repo]": "new" };
const adminPages = readdirSync(adminDir, { recursive: true, encoding: "utf8" })
  .filter((file) => basename(file) === "page.tsx")
  .map((file) => ["admin", ...file.split(sep).slice(0, -1)]);

const loginRedirects = (body) =>
  body.replaceAll('\\"', '"').split('"digest":"NEXT_REDIRECT;replace;/login;').length - 1;

await group(
  `all ${adminPages.length} admin pages redirect anonymous requests themselves`,
  async () => {
    if (adminPages.length === 0) fail("found no page.tsx under src/app/admin");
    for (const folders of adminPages) {
      const unknown = folders.find((name) => /[[(@]/.test(name) && !SAMPLES[name]);
      if (unknown) {
        fail(`${folders.join("/")}: add a value for ${unknown} to SAMPLES`);
        continue;
      }
      const path = `/${folders.map((name) => SAMPLES[name] ?? name).join("/")}`;
      // In a router state tree, a folder with a value is [name, value, "d", null].
      const segments = folders.map((name) =>
        SAMPLES[name] ? [name.slice(1, -1), SAMPLES[name], "d", null] : name,
      );

      // A real 307 when no Suspense boundary stands above the layout, else both redirects in a 200.
      const res = await fetch(`${base}${path}`, { redirect: "manual" });
      const html = await res.text();
      const sent =
        res.status === 307
          ? res.headers.get("location") === "/login"
          : res.status === 200 && loginRedirects(html) >= 2;
      if (!sent) fail(`${path} as HTML (${res.status}) did not redirect to /login`);

      // This tree claims that the browser already holds the layout, so Next renders only the page.
      const tree = segments.reduceRight(
        (child, segment) => [segment, { children: child }],
        ["__PAGE__", {}, null, "refetch"],
      );
      const { body: rsc } = await get(path, {
        redirect: "follow",
        headers: {
          RSC: "1",
          "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(["", { children: tree }])),
        },
      });
      if (loginRedirects(rsc) < 1) {
        fail(`${path} as RSC with a forged state tree: the page did not redirect to /login`);
      }
    }
  },
);

// The one page that may stand in a frame. It shows hidden sections, so it has a gate of its own.
await group("/preview redirects anonymous requests, and no other page can be framed", async () => {
  const res = await fetch(`${base}/preview`, { redirect: "manual" });
  if (res.status !== 307 || res.headers.get("location") !== "/login") {
    fail(`/preview (${res.status}) did not redirect to /login`);
  }
  for (const [path, parents] of [
    ["/", "'none'"],
    ["/login", "'none'"],
    ["/admin", "'none'"],
    ["/preview", "'self'"],
  ]) {
    const { headers } = await fetch(`${base}${path}`, { redirect: "manual" });
    const policy = headers.get("content-security-policy") ?? "";
    if (!policy.includes(`frame-ancestors ${parents}`)) {
      fail(`${path} does not have the policy frame-ancestors ${parents}`);
    }
  }
});

// Vercel serves this only in production, so a local 404 is expected; only a wrong redirect
// is actionable.
{
  const res = await fetch(`${base}/_vercel/insights/script.js`, { redirect: "manual" });
  const location = res.headers.get("location") ?? "";
  if (location && !location.includes("/_vercel")) {
    fail(`analytics script redirected to ${location}, so Web Analytics would collect nothing`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("PASS: every route serves the content it should");
