# AI Agent Guidelines

Last updated: 2026-12-31

The working-discipline and multi-agent-safety rules that used to live here were a verbatim copy of `~/.claude/CLAUDE.md`, which is already loaded into every session. They were deleted rather than maintained in two places. This file now carries only what is true of **this repo** and cannot be derived from reading it quickly.

---

## Project

Personal portfolio and site for Nikhil Rajput, deployed at https://nixrajput.com. A database-driven Next.js app: every section of the homepage is content managed through an authenticated admin area rather than hardcoded.

| Area          | Detail                                                        |
| ------------- | ------------------------------------------------------------- |
| Runtime       | Node 26, pnpm (lockfile `pnpm-lock.yaml`), TypeScript, ESM    |
| Framework     | Next.js 16 (App Router) + React 19                            |
| Styling       | Tailwind CSS v4 (CSS-first `@theme`, no `tailwind.config.js`) |
| Data          | Drizzle ORM + Postgres; migrations in `drizzle/`              |
| Auth          | NextAuth v5 (beta), admin-only                                |
| Platform      | Vercel - Blob (uploads), Analytics, Speed Insights            |
| Email         | Resend (testimonial notifications)                            |
| Lint / format | ESLint + Prettier - double quotes, semicolons, 100 columns    |
| Tests         | Vitest (unit/component) + Playwright (e2e in `e2e/`)          |

### Layout

```
src/app/                 App Router routes
src/app/admin/           authenticated CRUD for every content type
src/app/api/             route handlers (upload, revalidate, testimonials, auth)
src/app/art/[repo]/      the drawing of one project, for quick view
src/app/preview/         the home page for the frames of the admin panel
src/app/globals.css      the entire design system - read the notes inside before editing
src/components/home/     homepage sections (Hero, About, Projects, ...)
src/components/ui/       primitives (Button, avatar)
src/components/admin/    admin shell, its kit and the pages
src/components/real/     RealSize and SiteFrame: real parts of the site, shown small
src/lib/liquid/          the motion engine
src/lib/art/             picture of a project, and the SVG cleaner
src/lib/suggest.ts       title and tags for a repository that becomes a project
src/styles/              component CSS, imported by its component
public/art/              the drawings of the projects (rules in its README.md)
src/db/schema.ts         Drizzle schema, single source of truth for content types
src/db/seed.ts           `pnpm db:seed`
src/lib/queries.ts       the homepage's data reads
src/lib/projects.ts      merges DB curation rows with cached GitHub stats
src/lib/github-cache.ts  24h-TTL GitHub cache, never throws
src/lib/seo/site.ts      SITE constants (canonical URL, title, description)
scripts/                 check-art-trace, check-routes and check-vitals
```

## Things that will bite you

1. **The build is `next build --webpack`, not Turbopack, and that is deliberate.** `sharp` is a native addon used server-side for image optimisation. Turbopack rewrites it into a hashed external module that Vercel cannot `dlopen`. `next.config.js` also marks it in `serverExternalPackages`, together with `jsdom`, which the SVG cleaner needs. WARNING: Do not "modernise" the build script. Commits `9e79c27` and `fc7bb71` exist because this broke in production twice. `pnpm dev` still uses Turbopack, which is fine.

2. **The homepage is ISR-prerendered at build time, so a build needs a reachable, migrated, seeded database.** `src/app/page.tsx` queries Postgres during prerender. This is why CI starts a Postgres service and runs `drizzle-kit migrate` + `db:seed` **before** `pnpm build`. It is also why a build with no `DATABASE_URL` fails in a way that looks unrelated to the database.

   **A preview on Vercel runs only the migrations that `master` has.** `scripts/vercel-build.sh` migrates in production, and in a preview whose `drizzle/` is the one of `master`. A pull request may still change its own migration until the merge, so it never runs before. A preview of a branch with a new migration could not read the new columns. So `ignoreCommand` in `vercel.json` skips it, and Vercel shows it as canceled. A new migration must also fit the code that is live, because it runs before the new code does, and a rollback on Vercel does not undo it. So only add. Remove a column one release after the last code that reads it. `src/app/__tests__/vercel-build.test.ts` guards this.

   **`revalidate = 43200` (12h) is a cost decision, not a freshness one.** Neon bills the wall-clock time that the compute endpoint is _awake_. Any query wakes it for the whole auto-suspend window, so a short window never lets it sleep. At `revalidate = 60`, the endpoint stays up ~730 h/month against a 100 h budget shared across every project. Content freshness does not depend on this timer at all. All ~30 mutations in `src/app/admin/actions.ts` call `revalidatePortfolio()`, which publishes immediately. The timer exists only so that the 24h GitHub cache TTL is noticed on schedule. A 12h value makes the real refresh interval land on 24h, not the ~25h that a 1h window produced. Raising it is nearly free. Lowering it is not.

3. **Do not add unlayered CSS resets to `globals.css`.** An unlayered rule (`* { margin: 0 }`, `a { color: inherit }`, `button { background: transparent }`) beats every Tailwind utility regardless of specificity, because unlayered CSS outranks layered utilities. This silently broke app-wide spacing and button text colours before. Tailwind v4 Preflight already resets correctly inside its layer. The file carries long comments saying this at each site - read them before touching it.

4. **The `@theme` -> `:root`/`.dark` indirection in `globals.css` is load-bearing.** Tailwind v4 only generates opacity modifiers (`/40`, `/[0.02]`) for colours registered as `--color-*` in `@theme`, but `@theme` cannot hold theme-switched values. So `@theme` declares `--color-surface: var(--surface)` and the raw value flips in `:root`/`.dark`. Swapping colour _values_ is safe. Restructuring this pattern silently kills every `border-(--brand-deep)/40` in the codebase.

   The default palette lives in **`src/lib/brand.ts`**, the build-time source of truth. `globals.css` mirrors it by hand, because CSS cannot import TypeScript. `src/app/globals.theme.test.ts` derives its expectations from `brand.ts` to assert that the mirror still holds. So a colour change fails the suite until you update both. Token names are hue-neutral (`deep`/`mid`/`bright`). The old `violet`/`cyan`/`pink` names stopped being true at the Glacier rebrand, and would be wrong again on any future palette.

5. **There are two colour sources, and which one to use is a real decision.** Visitors can pick a brand palette at runtime (`src/hooks/usePalette.ts`, chosen in `AppearanceMenu`, applied as `data-palette` on `<html>`, with `[data-palette]` blocks in `globals.css`). That splits colour consumers in two:

   - **`brand.ts` constants** for anything server-rendered and shared, which a per-visitor choice cannot reach. They are `opengraph-image.tsx` (Satori at the edge), `manifest.ts` (JSON) and `notify.ts` (email HTML, where custom properties are unsupported). These always show the default, correctly.
   - **CSS variables** for DOM chrome that must follow the choice: Tailwind classes, the CSS in `src/styles`, the drawings, and `Logo.tsx` (SVG `stop-color` resolves `var()`).

   Iris is the default and is represented by the **absence** of `data-palette`, since it lives in `:root`/`.dark`. Adding a `[data-palette="iris"]` block would be a second definition that could disagree with the first. The theme test asserts that it does not exist. Decorative glows must use the `--brand-*-rgb` channel lists (`rgb(var(--brand-deep-rgb)/0.55)`), not literal `rgba()`. Otherwise they silently keep the old palette. Five of them did exactly that, invisible to a hex search because they were written in decimal.

6. **Every page under `src/app/admin` checks the session itself, with `await requireAdminPage()` as its first line.** The check in `src/app/admin/layout.tsx` is not enough. Next renders a page beside its layout, and a partial request (`RSC: 1` with a router state tree) skips the layout. So a redirect in the layout alone still sends the page's data. Before 2.5.4, this gave every admin page to anyone who asked. A page with its own `<Suspense>` awaits the check outside of it. Treat a `generateMetadata` that reads private data the same way. `src/app/admin/pages.test.ts` finds each `page.tsx` by itself and fails if one runs a query without a session.

   Without a session, a plain visit to an admin page gets a real 307 to `/login`, because no Suspense boundary stands above the admin layout. A partial request gets a 200 that carries `NEXT_REDIRECT`. So a status code alone proves nothing. The 307 also comes when only the layout has the check. `scripts/check-routes.mjs` therefore asks for each page a second time as a partial request, which only the check of the page itself can redirect.

   **Never add a `loading.tsx` (or another Suspense boundary) above the public pages.** It puts the whole server HTML in a hidden segment that only a script reveals, so a visitor whose scripts fail sees a spinner. `src/app/admin/loading.tsx` is gone too, because it stood above every admin page. Each admin folder has its own `loading.tsx`, and the dashboard has a `<Suspense>` in its page. `e2e/before-scripts.spec.ts` checks the public pages with JavaScript off.

7. **Every homepage section is behind a `sectionVisibility` toggle** (`profile.sectionVisibility`, edited in `/admin/settings`). A hidden section runs no query and sends no content. Its script stays in the one chunk of the page. Never write a test or check that asserts on section copy like "Projects" - a legitimate admin action would fail it. Anchor on `SITE` in `src/lib/seo/site.ts` instead.

8. **Static metadata icons keep their extension.** `apple-icon.png` serves at `/apple-icon.png`. A bare `/apple-icon` is a 404. The App Router's apple-icon convention also rejects SVG, so this one must stay a PNG.

9. **`next dev --turbopack` does not hot-reload `globals.css`. Restart the dev server after editing it.** HMR silently keeps serving the previously compiled stylesheet. So a token change appears to do nothing, and the obvious conclusion (that the CSS is wrong) is wrong. A diff of the served `/_next/static/chunks/*.css` against the source showed this: it still carried the old custom-property names minutes after the edit. To check that a CSS change is actually live, grep the served stylesheet rather than trusting the page. For CSS, "server responds 200" is not a readiness signal.

10. **The root layout decides most of the JavaScript of every public route.** `ThemeProvider`, `Glow`, `HashScrollFix` and three analytics scripts are client components on every route, `/login` included. `pnpm check:vitals` holds a budget for each route, a ceiling that only goes down. A jump means that something new reached the client, so find it before you raise a budget. `artSvg` is large: never put it into the props of a client component.

11. **Upload size is chosen per folder, and getting it wrong is invisible until someone looks.** A picture must be under 4 MB (`PICTURE_MAX` in `src/lib/limits.ts`), because Vercel refuses a request over 4.5 MB before our code runs. `src/lib/blob.ts` has three entry points: `uploadIcon` fits inside **128px** (skill icons), `uploadAvatar` **1024px at quality 90**, `uploadProjectMedia` **1600x1000**. For a while, the profile portrait went through `uploadIcon`. So it was stored at 128px, and About upscaled it roughly 5x. It looked "dull and blurry", with nothing failing anywhere. `src/lib/__tests__/blob-avatar.test.ts` pins the boxes. Note also that a quality other than 75 must be listed in `images.qualities` in `next.config.js`. Next 16 allowlists it and rejects anything else with a 400 from the optimiser.

    Every SVG goes through `cleanSvg` in `src/lib/art/clean.ts` before it is stored, up to 50 KB. `projects.art_svg` goes inline into the public page, so never write a text into that column that did not come from `cleanSvg`. The upload folder `art` stores nothing. It answers with the cleaned text.

12. **An admin change either waits for Save or shows at once.** A whole-page form (profile, project editor) uses `useDirtyForm` with `SaveBar`: Save works only when something changed, and a click on a link asks first. The hook compares a serialised `FormData` snapshot on each `input` and `change` event. A field that writes a hidden input from React state changes the DOM value with **no native event**, so it must dispatch a bubbling `input` (`src/hooks/useAnnounceValue.ts`). Otherwise an image-only edit leaves Save disabled. Switches, the order, a delete and the removal of the portrait use `useQuick` (also through `useReorder` and `useDelete`): the change shows at once, and goes back if the server refuses. The Undo of a delete stays beside later messages for its ten seconds, any other message gives way to the next one. A failure on a page that he left goes through `toastFailure`: it has its own mark and also stays ten seconds. A failed save never empties a form. So a server action returns a failure as an `ActionResult` value, because Next.js hides the message of a thrown error in production. `PortraitField` (`src/components/admin/profile/`) stands outside the profile form and submits no field. It is the sole writer of `profile.avatarUrl`, and commits through `setProfileAvatar` on upload. The profile form omits the key entirely, and also `stats` and `sectionVisibility`, which it does not own. Every save of the profile, a list entry or a project sends only the fields that changed (`onlyChanged` in `src/components/admin/serialize.ts`), and the actions write only those (`readChanges`), so a second tab does not write old values back. That is what stops a Save fired mid-upload from writing back the previous URL. The action also rejects hosts that `next/image` cannot serve (`src/lib/image-hosts.ts`, pinned to `next.config.js` by its own test), because the public page would show nothing. The limits of the profile texts stand in `src/lib/limits.ts`, one place for the form, the server and the preview.

13. **`/preview` is the real home page for the frames in the admin panel, and the only page that may stand in a frame.** `src/components/real/SiteFrame.tsx` shows it and sends it a draft, `src/lib/preview.ts` checks and merges the draft. The page loads the hidden sections too, so it checks the session itself before it reads anything. In `next.config.js` its headers stand after the general entry, because the last one wins. Everything in the root layout that counts a visit or keeps the place of a visitor must stay off there (`NotInPreview`, `src/lib/place.ts`). Never use `scrollIntoView` in a home section without a click: it also scrolls the admin page around the frame. Do not use `next/dynamic` in `HomeSections`: with the preview, the public page would load 53 KB more. `RealSize` is the other way to show a real part: it lays the part out as wide as on the site, zooms it into its box and makes it `inert`, so what a person must use stands beside it.

14. **Motion belongs to the class `live` on `<html>`, and nothing may be hidden by it alone.** An inline script in the layout sets the class before the first paint: the saved choice, else not reduced motion (`src/lib/look.ts`). It is also set when the bundles never load. So a script hides an element only after it runs, and only if the element is still below the screen. The server renders each section completely, and `e2e/before-scripts.spec.ts` checks that. Start motion with `useLiquid` (`src/hooks/useLiquid.ts`) and a stable `start`: it starts and stops with the switch. The engine is `src/lib/liquid/`, with one frame loop in `clock.ts`. Animate only `transform`, `opacity`, `clip-path` and `stroke-dashoffset`, read no layout after a style write in one frame, and keep React state out of the frame loop. Every section must also print completely.

15. **Component CSS is in `src/styles/<name>.css`, in the components layer.** Its first line is `@layer theme, base, components, utilities;`, and every rule is inside `@layer components`, so a Tailwind utility on the same element wins. Only the component that needs a file imports it. The minifier of the production build changes CSS: it breaks `initial-value: 0%` of an `@property` (use `<length-percentage>`) and an `animation` shorthand without a name (write longhands). Check animations against a production build too.

16. **The drawings of the projects are inline SVG.** `src/lib/art/read.ts` picks one on the server. `artOf` in `kind.ts` holds the rule for the files of `public/art`, also for the editor: the picked one, else the one named after the repository, if no kind is picked. So a new `public/art/<repo>.svg` needs no change in the database. `apart` puts a mark before every id, so that two drawings on one page do not disturb each other. Only a top pick carries its drawing in the page. Quick view loads any other from `/art/<repo>`, which asks GitHub nothing and sends a sandboxing CSP. The files are read at run time, so `next.config.js` adds them to the build trace and `scripts/check-art-trace.mjs` checks it. The rules for a drawing are in `public/art/README.md`.

17. **Unsaved text of the admin panel is kept in `sessionStorage`** (`src/components/admin/kept.ts`), because nothing can stop the back button. The key holds the id of the record (`project:12`, `question:new`), never its name, so the text cannot come back in another record. Only the changed fields are kept. `useDirtyForm` and `RecordDialog` put them back. A save, "Discard" and "Leave without saving" remove them. He can also open a record again while its save still runs. The new form or dialog then waits for that save (`running` in both files), so nothing is sent twice and no newer text gets lost. The `check` of `useDirtyForm` listens on the window, not on the form: before React has heard an event, a new state draws the old text over the typed one.

## Adding a brand palette

Visitors pick a palette at runtime, so adding one touches four places and the pieces are checked against each other:

1. `src/lib/palettes.ts` - add the id to `PaletteId` and an entry to `PALETTES` with its three-stop ramp.
2. `src/app/globals.css` - add all three blocks: `[data-palette="<id>"]`, `[data-palette="<id>"]:not(.dark)` and `[data-palette="<id>"].dark`.
3. `src/app/layout.tsx` - add the id to the allowlist in the palette pre-paint `<script>`, or the choice will not survive a reload. This is the easy one to miss.
4. `pnpm test` - `globals.theme.test.ts` fails if the picker swatch and the CSS disagree.

Check both themes. `multiply` on paper accumulates, where `lighter` on a dark ground falls off fast. So a value that works in one theme can wash out the other.

Changing the **default** palette instead means editing `src/lib/brand.ts` plus its `:root`/`.dark` mirror in `globals.css`. Also edit `src/app/icon.svg` and `assets/logo.svg` by hand. They are static files and cannot follow a runtime choice.

## Commands

```bash
pnpm dev          # Turbopack dev server on port 4000
pnpm db:seed      # seed the database
pnpm db:studio    # inspect it
```

The gate, run by CI and `.githooks/pre-push` (enable once per clone with `git config core.hooksPath .githooks`):

```bash
pnpm lint && pnpm format:check && pnpm check:spell && pnpm typecheck && pnpm test
```

Plus, in CI only, `pnpm build` and two checks that need a running server:

```bash
pnpm build && pnpm start
pnpm check:routes    # drawings in the build trace, and every route serves the right CONTENT
pnpm check:vitals    # per-route JS payload and TTFB budgets
```

The browser tests run in CI on the production build, as `playwright.config.ts` says. They need the seed plus `e2e/data.sql`, on a database whose name starts with `zz_dummy`. Without that name the admin specs skip themselves, and without that data the project specs fail.

`check:vitals` refuses to measure a dev server or a different site on the port. Both produce believable-but-wrong numbers - a dev server serves unminified bundles. Point `BASE_URL` at a production build. `pnpm build` is deliberately **not** in the pre-push hook. It is a webpack build that also needs a live seeded database, and a minute-plus gate teaches people to reach for `--no-verify`.

## Conventions

- Prettier owns formatting: double quotes, semicolons, trailing commas, 100-column lines, 2-space indent. Do not hand-format. Run `pnpm format`.
- Conventional Commits per the repo's own `.gitmessage`, which is authoritative: imperative subject `<=` 50 chars, no trailing period, body bullets starting `- ` wrapped at 72. It says explicitly **never** to add `Generated with Claude Code`, `Co-Authored-By`, or author trailers, and no commit in this repo's history has one. `.claude/settings.json` sets `includeCoAuthoredBy: false` to match.
- **Never use em-dashes.** Use a hyphen instead. This applies to code comments, commit messages, and prose.
- Markdown prose is never hard-wrapped: one line per paragraph and per list item. Do not re-wrap these files to a column.
- New words go in `cspell.json`, which the gate checks over `src/`, `scripts/` and root markdown. **`src/db/seed.ts` is excluded on purpose.** It is sample content, so its testimonial authors and employer names churn freely. Listing them turned the dictionary into a registry of throwaway data. Do not add seed-only names back. Change the seed instead. Names that are part of the site's real identity (`Nikhil`, `nixrajput`, `Rajput`, all in `src/lib/seo/site.ts` and elsewhere) do belong in the dictionary.
- The PR title becomes the squash commit message. `master` is protected: PR required, squash-only merges, admins may self-merge.

## Versioning and release

Every PR must bump `version` in `package.json`, unless it changes only `.github/`, `.nvmrc`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `SECURITY.md` or `CODE_OF_CONDUCT.md`. `version-check.yml` enforces it as the required check **`package.json version bumped`**. On merge to `master`, `release.yml` reads that version and creates tag `v<version>` plus a GitHub Release, skipping idempotently if the tag already exists. There is no manual tagging step.

## Content model

`src/db/schema.ts` is the source of truth. Adding a content type means adding:

- a table
- a migration (`pnpm db:generate`)
- an admin page under `src/app/admin/` (for a list, a client component around `ListPage` in `src/components/admin/lists/`, which covers text, link, area, select, switch, drawing and icon fields, the order, and a delete with Undo)
- server actions in `src/app/admin/actions.ts`, which call `requireAdmin()` first and `revalidatePortfolio()` last
- a read in `src/lib/queries.ts`

Image fields upload to Vercel Blob through `src/app/api/admin/upload`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
