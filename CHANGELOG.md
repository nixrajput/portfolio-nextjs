# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [3.0.0]

- New design of the home page, the testimonial form, the sign-in page and the admin panel.
- The page moves like liquid. The switch "Animations" turns it off, and reduced motion is respected.
- Every section reads completely without JavaScript, and it prints.
- The active tagline fills a section of its own after the first screen.
- Each project has a living drawing: picked, uploaded or by its kind. Uploaded SVG files are cleaned.
- The testimonial form shows the card while you write, and crops the photo without a library.
- The admin panel shows real cards, and the real home page before you save.
- You can open the links of a testimonial before you approve it.
- Less JavaScript: Framer Motion and two more packages are gone, and so is the canvas background.
- The custom cursor is gone. A light follows the mouse.
- The home page is renewed every 12 hours, also after a build with old GitHub data.

## [Unreleased]

### Added

- **Selectable brand palettes.** Five palettes (Iris, Glacier, Ember, Verdant, Magenta) chosen from a new appearance popover in the nav, persisted in `localStorage` and applied before first paint so there is no flash. Iris is the default.
- **Appearance popover** replacing the cycling theme button: light/dark/system are all visible, so returning to "system" is one click instead of cycling past the other two.
- **Project quick view.** A modal per project with cover image, README excerpt, language/stars/forks, tags and a screenshot gallery.
- **Featured showcase and language filter** in the Projects section: leading featured projects get large cells, everything else drops into a filterable grid with per-language counts.
- **Project media in the admin panel** - a cover image and up to six ordered screenshots, uploaded to Vercel Blob through a new 1600×1000 pipeline (`uploadProjectMedia`) rather than the 128px icon path.
- **README excerpts** cached per repo (`github_cache.readme_excerpt`), stripped of badge walls, HTML logo blocks and tables of contents.
- `pnpm check:routes` - asserts every route serves the right **content**, not merely a 200. Covers the homepage, metadata routes, icons and the admin auth gate.
- `pnpm check:vitals` - per-route JS payload and TTFB budgets, measured against a production build. Refuses to measure a dev server or a different site.
- `pnpm check:spell` - cspell over source, scripts and root markdown.
- `dependency-review`, `scorecard`, `stale` and `labeler` workflows, matching the rest of the fleet.
- Removed `public/screenshots/` and `scripts/populate-cache.ts`: the first became unreferenced when the README's screenshots section went, and the second was an undocumented cache warmer that the self-healing backfill makes unnecessary.
- Palette and theme fields on the bug-report template, and a palette checklist in the PR template: with five palettes and three theme modes a visual report is not reproducible without them.

### Changed

- The Code of Conduct and the sponsor links now come from the shared `nixrajput/.github` repo.
- **Brand palette consolidated into `src/lib/brand.ts`.** It had been hardcoded across eight files and had already drifted - `manifest.ts` and `global-error.tsx` used `#07070c` as the dark ground while `globals.css` said `#060c0e`. `globals.theme.test.ts` now derives its expectations from `brand.ts`, so the CSS mirror cannot drift silently.
- Brand tokens renamed to hue-neutral names (`--brand-deep` / `--brand-mid` / `--brand-bright`); the old `violet` / `cyan` / `pink` names had stopped being true at the Glacier rebrand.
- **Ambient background retuned per theme.** `multiply` on paper accumulates where `lighter` on a near-black ground falls off fast, so one shared alpha could only be right for one of them - light mode had become a full-viewport wash with no focal point. Alphas are now per-theme and blob radii are tighter (0.34–0.42, from 0.46–0.55).
- **Years of experience is derived from the experience rows** instead of GitHub's first-contribution year, which measured how long the account had existed and counted hobby years as professional. Label updated to "Years of experience".
- Pre-push hook extended from lint + format to lint + format + spell + typecheck + tests. The build stays in CI: it is a webpack build needing a live seeded database, and a minute-plus gate teaches people to reach for `--no-verify`.
- `AGENTS.md` rewritten: the duplicated copy of the global working-discipline rules was removed in favour of project-specific pitfalls.
- Admin dashboard now surfaces a stat for every content section (projects, experiences, skills, services, social links, funding links, FAQs, testimonials) plus a profile status and testimonial moderation breakdown.
- Extracted a shared `AdminCrudPage` so the eight content sections no longer duplicate their list/dialog scaffold.
- Service icons load one at a time by lucide icon name (for example `code`), so pages no longer ship every lucide icon.
- The site runs on Node 26: `.nvmrc` is `26` and `engines.node` is `26.x`, so Vercel builds and serves it on Node 26.
- pnpm replaces Bun as the only package manager. Run `pnpm install` once after you pull; the command names stay the same.
- Next.js 16.5.3, which contains the eight security fixes of 16.5.2.
- `pnpm db:seed` runs on Node directly. Migrations, the seed and the e2e tests read `.env.local`.

### Fixed

- The page stayed blank until the scripts ran, or showed only a spinner without JavaScript. The server HTML now shows everything.
- Printing before scrolling left the lower sections blank.
- A signed-out visit to `/admin` now gets a real redirect to `/login`.
- `/testimonials/new` had no submit button. It now sends, shows errors, thanks the sender and keeps the keyboard focus.
- A request that never reached the server left the testimonial form stuck on "Submitting…".
- Visitors who prefer reduced motion got a React hydration error.
- The top bar had no background after a reload in the middle of the page.
- The GitHub skill icon was almost invisible, and the Express icon showed inverted colours in light mode.
- `/favicon.ico` returned 404.
- Years of experience subtracted calendar years, so a career one month old could report a full extra year. It now counts elapsed months. The live figure is unchanged at 5.
- The quick view's only close button sat on the cover image with no backdrop, so a light cover in light theme made the dismiss control invisible. The cover now carries a top scrim.
- README excerpts rendered HTML entities verbatim, so visitors read "&middot;" and "&plusmn;" under "From the README" on the two leading showcase projects. `toExcerpt` now decodes named, numeric and hex entities.
- A palette chosen in one tab ticked in another tab's menu but left its colours unchanged: the `data-palette` attribute was written only by the click handler, never on a store change. It now tracks the store, which also recovers a stored id the pre-paint allowlist did not know.
- The `readme_excerpt` backfill could retry forever for a repo that was renamed, deleted or made private: those paths performed no write, so the NULL refresh trigger never cleared.
- A failed screenshot upload discarded every image already uploaded in the same batch, orphaning them in Blob. Uploads now commit one at a time.
- Two identical screenshot URLs shared a React key, so removing one deleted both.
- Bare `[data-palette]` blocks tied with `:root` at specificity (0,1,0) and won only by source order, contradicting the comment above them. They are now `:root[data-palette]`, and the theme test requires the prefix.
- `check:vitals` measured its `ttfb` field after reading the response body, making it time-to-last-byte, so a larger page reported as a latency regression.
- Hidden projects were still fetched from GitHub, costing a repo call, a README call and a cache row each for rows the site never renders.
- README excerpts stayed blank on an existing deployment. The cache only refreshed on a >24h TTL, so rows written before the `readme_excerpt` column existed were served as-is and rendered nothing. A NULL excerpt now counts as stale, which backfills them on the first request after deploy; `""` records "checked, no README" so a repo without one is not refetched forever.
- Featured projects would not have changed on an already-populated database: `db:seed` returns early when a profile row exists, so editing its featured list only affects a fresh install. Migration `0017` applies the same change to existing data on deploy.
- A tag duplicating a project's language rendered twice on the card ("Dart Dart" on three projects); the language chip now wins and the duplicate tag is dropped.
- Five decorative glows kept the old palette through a rebrand because they were literal `rgba()` in decimal, invisible to a hex search. They now read `--brand-*-rgb` channel lists.
- `siphon` was tagged `TypeScript`; it is a Go binary.
- `README.md` claimed the production build uses Turbopack. It uses webpack, deliberately, because Turbopack breaks `sharp` on Vercel.
- `.claude/settings.json` denied only relative `./**/.env` paths, so an absolute path was not covered; added absolute variants plus `.p12`/`.pfx`/`.cert` and `Edit(...)` rules.
- `includeCoAuthoredBy` was `true`, contradicting the repo's own `.gitmessage`, which forbids those trailers.

- **Security:** admin-managed link URLs are validated with `z.httpUrl()`, rejecting `javascript:`/`data:` schemes that could otherwise be stored and rendered as an `href`.
- **Security:** the `/api/revalidate` secret is compared in constant time, and the avatar URL in admin notification emails is HTML-escaped.
- Postgres client sets `prepare: false` so it works under transaction-mode connection poolers (e.g. Neon pooled URLs) as well as direct connections.
- A missing profile avatar falls back to a bundled asset instead of rendering a broken image.
- Migrated to Tailwind v4 CSS-variable shorthand and dropped deprecated Zod 4 APIs.

### Security

- Upgraded Next.js to 16.4.6, closing 39 Next.js advisories. Every dependency is pinned exactly, at its latest release except TypeScript.
- Added a Content-Security-Policy, HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` headers to every response.
- Admin sign-in checks the GitHub user id in `ADMIN_GITHUB_ID`, not the login, so a renamed account's reused login cannot sign in.
- JSON-LD escapes `<`, so admin-authored FAQ text cannot close its script tag.
- `pnpm db:seed` writes demo testimonials only to a localhost database, so seeding production never publishes them.
- GitHub Actions are pinned by commit SHA, and the version check now compares against the real base version.
- Updated `cross-spawn`, `minimatch` and `postcss-selector-parser`, and removed an old `esbuild`, which closes six advisories.
- Dependabot opens security and version updates for npm packages and GitHub Actions.

---

## [2.0.0] - 2025-01-01

Complete rebuild on Next.js 16 with a database-driven content layer, admin panel, and full CI/test suite. The v1 codebase (Next.js + Sass + static data files) is retired entirely.

### Added

- **Next.js 16 App Router** with Turbopack for dev and build.
- **React 19** throughout.
- **Tailwind CSS v4** design system replacing the old Sass setup.
- **Drizzle ORM + PostgreSQL** (via postgres-js): all portfolio content (profile, projects, experiences, skills, services, social links, taglines, funding links, testimonials) is now stored in and served from a relational database.
- **Admin panel** at `/admin` - full CRUD for all content types, protected by GitHub OAuth (Auth.js v5). Access restricted to the `ADMIN_GITHUB_LOGIN` GitHub account.
- **Testimonials feature** - public submission form with optional avatar upload to Vercel Blob, moderation queue in the admin panel, and Resend email notifications to the admin on new submissions.
- **GitHub cache** - project metadata (stars, forks, descriptions) fetched from the GitHub API server-side and revalidated hourly; enriches DB project rows without exposing the token to the client.
- **SEO / GEO** - structured metadata, Open Graph, Twitter cards, Google Search Console verification, and `robots.txt` generated from the DB profile row.
- **Vercel Analytics** and **Google Analytics** integration.
- **Vitest** unit tests with Testing Library; **Playwright** end-to-end tests.
- **CI** workflow running lint, type-check, unit tests, and Lighthouse audits on every push.
- **Pre-push git hook** (`.githooks/pre-push`) running ESLint + Prettier-check before every push.
- **Framer Motion** animations.
- **Geist** font replacing Poppins.
- **Conventional Commits** enforced via `.gitmessage` template.

### Removed

- Sentry error monitoring (not required for a personal portfolio).
- All static `data/` TypeScript files - content is now DB-driven.
- Sass / SCSS stylesheets - replaced by Tailwind CSS v4.
- Poppins font.
- npm / pnpm / Yarn support - Bun is the only supported package manager.

### Changed

- Minimum runtime: Bun ≥ 1.1; Node.js is no longer used for local development.
- Dev server port changed from 3000 to 4000.

---

## [1.1.0] - 2024-01-01

Legacy v1 release (Next.js + Sass + static data).

[Unreleased]: https://github.com/nixrajput/portfolio-nextjs/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/nixrajput/portfolio-nextjs/compare/v1.1.0...v2.0.0
[1.1.0]: https://github.com/nixrajput/portfolio-nextjs/releases/tag/v1.1.0
