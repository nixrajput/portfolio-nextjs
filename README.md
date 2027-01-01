<div align="center">

<img src="https://raw.githubusercontent.com/nixrajput/portfolio-nextjs/master/assets/logo.svg" width="76" alt="Nikhil Rajput">

# Nikhil Rajput · Portfolio

<em>A portfolio that is edited, not redeployed.</em>

<br />

[![CI](https://github.com/nixrajput/portfolio-nextjs/actions/workflows/ci.yml/badge.svg)][ci]
[![Lighthouse](https://github.com/nixrajput/portfolio-nextjs/actions/workflows/lighthouse.yml/badge.svg)][lighthouse]
[![Stars](https://img.shields.io/github/stars/nixrajput/portfolio-nextjs?color=7C3AED)][repo]
[![Contributors](https://img.shields.io/github/contributors/nixrajput/portfolio-nextjs?color=7C3AED)][contributors]
[![License: MIT](https://img.shields.io/github/license/nixrajput/portfolio-nextjs?color=7C3AED)][license]
[![Last commit](https://img.shields.io/github/last-commit/nixrajput/portfolio-nextjs?label=last%20commit)][repo]
[![Issues](https://img.shields.io/github/issues/nixrajput/portfolio-nextjs?label=issues)][issues]
[![PRs](https://img.shields.io/github/issues-pr/nixrajput/portfolio-nextjs?label=PRs)][pulls]

<strong>Every section DB-driven &middot; GitHub OAuth admin &middot; light / dark / system &middot; five brand palettes &middot; ISR with on-demand revalidation</strong><br>
<sub>There is no benchmark here, and a portfolio site does not deserve one. What is checkable instead: <strong>unit tests</strong> with Vitest and <strong>browser tests</strong> with Playwright, which include the public pages with JavaScript off; a route check that asserts every page serves the <em>right content</em> rather than a 200, which is the only way to test an <a href="https://github.com/nixrajput/portfolio-nextjs/blob/master/scripts/check-routes.mjs">admin route that is protected <em>and</em> returns 200</a>; per-route JS payload and TTFB budgets measured against a production build, which <a href="https://github.com/nixrajput/portfolio-nextjs/blob/master/scripts/check-vitals.mjs">refuse to measure a dev server</a> because unminified bundles read several times heavier; and Lighthouse gating <strong>accessibility, best practices and SEO at &ge; 0.90</strong> on every pull request. <a href="https://github.com/nixrajput/portfolio-nextjs/actions/workflows/ci.yml">See the runs</a>.</sub>

<br />

**[Live site][site]** &middot; [Stack](#stack) &middot; [Local setup](#local-setup) &middot; [Admin panel](#admin-panel) &middot; [Deployment](#deployment)

<sub><b>AI agents / LLMs:</b> the site is machine-readable at <a href="https://nixrajput.com/llms.txt"><code>llms.txt</code></a>, or as one blob at <a href="https://nixrajput.com/llms-full.txt"><code>llms-full.txt</code></a>. Repo conventions and pitfalls live in <a href="AGENTS.md"><code>AGENTS.md</code></a>.</sub>

</div>

---

## Table of Contents

- [Nikhil Rajput · Portfolio](#nikhil-rajput--portfolio)
  - [Table of Contents](#table-of-contents)
  - [Stack](#stack)
  - [Architecture overview](#architecture-overview)
    - [Structure](#structure)
  - [Prerequisites](#prerequisites)
  - [Local setup](#local-setup)
    - [1. Clone and install](#1-clone-and-install)
    - [2. Environment variables](#2-environment-variables)
    - [3. Database setup](#3-database-setup)
    - [4. Git hooks](#4-git-hooks)
    - [5. Run the dev server](#5-run-the-dev-server)
  - [Commands](#commands)
  - [Admin panel](#admin-panel)
  - [Deployment](#deployment)
  - [Contributing](#contributing)
  - [Contributors](#contributors)
  - [License](#license)
  - [Support the project](#support-the-project)
  - [Connect](#connect)

---

## Stack

| Layer           | Technology                                                          |
| --------------- | ------------------------------------------------------------------- |
| Framework       | [Next.js 16](https://nextjs.org/) (App Router, webpack build)       |
| UI library      | [React 19](https://react.dev/)                                      |
| Language        | TypeScript                                                          |
| Styling         | [Tailwind CSS v4](https://tailwindcss.com/), Geist font             |
| Animation       | CSS and a small engine of our own in `src/lib/liquid/`              |
| Icons           | [Lucide React](https://lucide.dev/)                                 |
| Database        | PostgreSQL via [postgres-js](https://github.com/porsager/postgres)  |
| ORM             | [Drizzle ORM](https://orm.drizzle.team/)                            |
| Auth            | [Auth.js v5](https://authjs.dev/) - GitHub OAuth                    |
| File storage    | [Vercel Blob](https://vercel.com/docs/storage/vercel-blob)          |
| Email           | [Resend](https://resend.com/)                                       |
| SVG cleaning    | [DOMPurify](https://github.com/cure53/DOMPurify) with jsdom         |
| Analytics       | [Vercel Analytics](https://vercel.com/analytics) + Google Analytics |
| Package manager | [pnpm](https://pnpm.io/)                                            |
| Unit tests      | [Vitest](https://vitest.dev/) + Testing Library                     |
| E2E tests       | [Playwright](https://playwright.dev/)                               |
| Deployment      | [Vercel](https://vercel.com/)                                       |

---

## Architecture overview

- **DB-driven content** - profile, projects, experiences, skills, services, social links, funding links, taglines, FAQs and testimonials are stored in PostgreSQL. `pnpm db:seed` fills an empty database, and the admin panel edits it. The profile drives the first screen (name, role marquee, the "Currently" line) and the About section (bio, portrait). One active tagline shows in the bar and as section 2 in big letters. Without an active tagline there is neither.
- **Liquid design** - the sections move like liquid, without an animation library. Motion runs only while `<html>` has the class `live`: it is on unless the system asks for reduced motion, and the switch "Animations" in the appearance menu saves the visitor's choice. Each page reads completely without JavaScript and with motion off.
- **Projects** - the featured projects are the top picks. The others are a list with a filter by language. Quick view shows the README excerpt, numbers, tags and screenshots of a project.
- **Project art** - each project has one picture: its cover image, else an uploaded SVG, else the picked drawing from `public/art/`, else the drawing of its picked kind, else the drawing in `public/art/` with the name of its repository, else a drawing of the kind that the server guesses, else a plain tile. The rules for a drawing are in [`public/art/README.md`](public/art/README.md).
- **Uploads** - the portrait, skill icons and project media (a cover image and up to six screenshots) are uploaded from the admin panel to Vercel Blob. Icons fit inside a 128px box, and project media fits inside 1600×1000. Every SVG is cleaned before it is stored. The database holds the cleaned text of an uploaded project drawing, up to 50 KB.
- **GitHub cache** - stars, forks, languages, descriptions and a README excerpt per repo, plus account-level followers/stars/repo counts, are cached in Postgres with a **24-hour TTL** and served from the last-known-good row so they never flash blank. A GitHub outage or rate limit falls back to the stale row rather than erroring. Only repos listed in the database are enriched.
- **Theming and brand palette** - light/dark/system plus five selectable brand palettes (Iris by default), chosen from the appearance menu in the nav and remembered in `localStorage`. `src/lib/brand.ts` is the build-time source of truth for the default; `globals.css` mirrors it as CSS variables and `src/app/globals.theme.test.ts` fails if the two drift. Server-rendered artifacts that cannot be per-visitor (Open Graph image, PWA manifest, notification emails) always use the default.
- **Testimonials** - visitors send a testimonial on `/testimonials/new` or in a dialog on the home page, with inline errors and an optional photo that they can crop. Nothing shows on the site before the admin approves it. Resend emails the admin about each new one.
- **Admin panel** - protected by GitHub OAuth (`AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET`), for the one GitHub user id in `ADMIN_GITHUB_ID` (`10887215` for `nixrajput`). Its cards and previews are those of the site.
- **SEO / GEO** - structured metadata, Open Graph, Twitter cards, Google verification, and `robots.txt` are generated from the database profile row and site config.

### Structure

```
src/app/          routes: the home page, the testimonial form, /login, /admin, /preview, /art, /api
src/components/   home/ and sections/ (the page), admin/, testimonials/, real/ (real parts, small)
src/lib/          data reads, GitHub cache, SVG cleaning (art/), motion engine (liquid/)
src/styles/       one CSS file for each component that needs its own
src/db/           Drizzle schema and seed
public/art/       the drawings of the projects
e2e/              Playwright tests
scripts/          checks that run against a build
```

---

## Prerequisites

- **[Node.js](https://nodejs.org/) 26** - the version in `.nvmrc`.
- **[pnpm](https://pnpm.io/)** - the only supported package manager. pnpm 10 or newer switches to the version pinned in `package.json` by itself.
- **PostgreSQL ≥ 14** - running locally or via a managed service (Neon, Supabase, etc.).
- A **GitHub OAuth App** for admin login (Settings → Developer settings → OAuth Apps).

---

## Local setup

### 1. Clone and install

```bash
git clone https://github.com/nixrajput/portfolio-nextjs.git
cd portfolio-nextjs
pnpm install
```

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values:

```bash
cp .env.example .env.local
```

| Variable                                | Required    | Description                                                                                   |
| --------------------------------------- | ----------- | --------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | Yes         | PostgreSQL connection string, e.g. `postgres://user:pass@localhost:5432/portfolio`            |
| `AUTH_SECRET`                           | Yes         | Random secret for Auth.js session encryption (`openssl rand -base64 32`)                      |
| `AUTH_GITHUB_ID`                        | Yes         | GitHub OAuth App client ID                                                                    |
| `AUTH_GITHUB_SECRET`                    | Yes         | GitHub OAuth App client secret                                                                |
| `ADMIN_GITHUB_ID`                       | Yes         | Numeric GitHub user id allowed into the admin panel (`10887215` for `nixrajput`). Find yours with `gh api users/<login> --jq .id` |
| `GITHUB_TOKEN`                          | Recommended | GitHub personal access token for project metadata fetching (higher rate limits)               |
| `BLOB_READ_WRITE_TOKEN`                 | Yes (prod)  | Vercel Blob token for image uploads (avatar, skill icons, project media, testimonial avatars) |
| `RESEND_API_KEY`                        | Yes (prod)  | Resend API key for admin notification emails                                                  |
| `RESEND_FROM_EMAIL`                     | Yes (prod)  | From address for emails, e.g. `Portfolio <noreply@nixrajput.com>` (verified domain)           |
| `CONTACT_EMAIL`                         | Yes (prod)  | Email address to receive testimonial submission notifications                                 |
| `REVALIDATE_SECRET`                     | Yes (prod)  | Secret for the `/api/revalidate` on-demand revalidation endpoint                              |
| `NEXT_PUBLIC_SITE_URL`                  | Yes         | Canonical site URL, e.g. `https://nixrajput.com`                                              |
| `NEXT_PUBLIC_GTAG_ID`                   | Optional    | Google Analytics measurement ID (e.g. `G-XXXXXXXXXX`)                                         |
| `NEXT_PUBLIC_GOOGLE_VERIFICATION_TOKEN` | Optional    | Google Search Console site verification token                                                 |

> The resume link is stored in the database (`profile.resumeUrl`) and managed from the admin panel - not via an environment variable.

### 3. Database setup

Run migrations to create the schema, then seed initial data:

```bash
pnpm exec drizzle-kit migrate
pnpm db:seed
```

### 4. Git hooks

Enable the pre-push gate once per clone:

```bash
git config core.hooksPath .githooks
```

This runs lint, the format check, the spell check, the typecheck and the unit tests before every push. Bypass in an emergency with `git push --no-verify`.

### 5. Run the dev server

```bash
pnpm dev
```

The site is available at [http://localhost:4000](http://localhost:4000).

---

## Commands

| Command                | Description                                                      |
| ---------------------- | ---------------------------------------------------------------- |
| `pnpm dev`             | Start dev server (Turbopack, port 4000)                          |
| `pnpm build`           | Production build (**webpack**, see the note below)               |
| `pnpm start`           | Start production server (port 3000)                              |
| `pnpm lint`            | Run ESLint                                                       |
| `pnpm lint:fix`        | Run ESLint with auto-fix                                         |
| `pnpm format`          | Format source files with Prettier                                |
| `pnpm format:check`    | Check formatting without writing                                 |
| `pnpm check:spell`     | Spell-check source, scripts and root markdown (cspell)           |
| `pnpm typecheck`       | Run `tsc --noEmit`                                               |
| `pnpm test`            | Run Vitest unit tests                                            |
| `pnpm test:watch`      | Run Vitest in watch mode                                         |
| `pnpm test:e2e`        | Run Playwright end-to-end tests                                  |
| `pnpm check:routes`    | Assert every route serves the right **content** (needs a build) |
| `pnpm check:vitals`    | Per-route JS payload and TTFB budgets (needs a server)           |
| `pnpm db:generate`     | Generate a new Drizzle migration                                 |
| `pnpm db:migrate`      | Apply pending migrations                                         |
| `pnpm db:push`         | Push schema changes directly (dev only)                          |
| `pnpm db:studio`       | Open Drizzle Studio                                              |
| `pnpm db:seed`         | Seed the database with initial data                              |

`check:routes` first reads the build output, to make sure that the server functions have the drawings.

> **The production build uses webpack, not Turbopack, on purpose.** `sharp` is a native addon used server-side for image optimization, and Turbopack rewrites it into a hashed external module that Vercel cannot load at runtime. `pnpm dev` still uses Turbopack.

`check:routes` and `check:vitals` run against a running server, so build and start first:

```bash
pnpm build && pnpm start
pnpm check:routes    # BASE_URL=http://localhost:4000 to check a dev server instead
pnpm check:vitals    # refuses a dev server: unminified bundles give meaningless numbers
```

---

## Admin panel

The admin panel is at `/admin` and requires authentication via GitHub OAuth.

- Only the GitHub account whose numeric user id is set in `ADMIN_GITHUB_ID` (`10887215` for `nixrajput`) can sign in. The id is checked, not the login, because a renamed login can be claimed by someone else.
- The dashboard shows the testimonial that waits first, the projects without a picture and the top picks.
- Testimonials: each one looks as on the site, with the sender's links under it. Approve, reject, take off the site, show first, or delete with Undo.
- Projects: choose which repos show and how, with title, blurb, tags, order, top pick and hidden. Pick a drawing or a kind, upload an SVG or a cover image, or paste the link of an image, and add up to six screenshots. A living preview shows the card. A delete has Undo. "Add from GitHub" lists the public repositories that are no projects yet, without archived ones and forks, and adds the chosen ones at once, hidden. It suggests the title and up to five tags, and it can fill the tags of projects that have none.
- Services, skills, experiences, FAQs, social links, funding links and taglines: each entry shows as its card on the site. Add, change, move, or delete with a question and Undo.
- Profile shows the real home page beside the form, with what is not saved yet. A new portrait saves at once.
- Settings turns each section on and off at once, beside the same page. A hidden section runs no query and sends no content.
- A page with unsaved changes asks before you leave it.

Uploads of images (portrait, skill icons, project cover and screenshots) require `BLOB_READ_WRITE_TOKEN` to be set.

Years of experience is derived from the experience rows' start years, not from GitHub - so it increments on its own each January and counts professional work rather than how long the GitHub account has existed.

---

## Deployment

The site is deployed on [Vercel](https://vercel.com/). The main branch deploys automatically.

1. Import the repository in Vercel.
2. Add all required environment variables in the Vercel project settings.
3. Provision a PostgreSQL database (Vercel Postgres / Neon) and set `DATABASE_URL` to its **pooled** connection string.
4. Seed the production database **once** by hand against the production `DATABASE_URL`: `DATABASE_URL=<prod> pnpm db:seed`. The seed is guarded (seed-if-empty), so it inserts the initial content only when the database is empty and never overwrites later edits.
5. Push to `master` - Vercel runs the `vercel-build` script, which applies pending migrations and then builds. A preview runs only the migrations that `master` has, and Vercel skips the preview of a branch with a new one. It does **not** seed; data seeding is the one-time manual step above, and further content changes are made in the admin panel.

The local `DATABASE_URL` stays pointed at your local Postgres for development; only the Vercel environment uses the production database.

**Upgrading to 2.5.0:** set `ADMIN_GITHUB_ID=10887215` in the Vercel project (Production and Preview) before you merge. 2.5.0 checks the GitHub user id instead of `ADMIN_GITHUB_LOGIN`, so without it nobody can sign in to `/admin`. `ADMIN_GITHUB_LOGIN` can be removed afterwards.

---

## Contributing

Contributions are welcome. Fork, branch, and open a PR - see [CONTRIBUTING.md](CONTRIBUTING.md) for the checks a PR has to pass. Bugs and ideas go to [Issues][issues]; vulnerabilities follow [SECURITY.md](SECURITY.md).

Repo conventions, the local gate, and the pitfalls worth knowing before touching the design system live in [AGENTS.md](AGENTS.md).

## Contributors

Thanks to everyone who has contributed to this portfolio.

<a href="https://github.com/nixrajput/portfolio-nextjs/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=nixrajput/portfolio-nextjs" alt="Contributors" />
</a>

## License

Licensed under the **MIT** license - see [LICENSE](LICENSE).

## Support the project

<div align="center">

This portfolio is MIT licensed and free to fork, always. If it saved you building your own admin panel and content layer, sponsorship is welcome.

<br />

<a href="https://github.com/sponsors/nixrajput">
  <img src="https://img.shields.io/badge/Sponsor_on_GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="GitHub Sponsors" />
</a>
<a href="https://ko-fi.com/nixrajput">
  <img src="https://img.shields.io/badge/Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white" alt="Ko-fi" />
</a>
<a href="https://buymeacoffee.com/nixrajput">
  <img src="https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy Me a Coffee" />
</a>

</div>

## Connect

<div align="center">

**Nikhil Rajput**

<a href="https://github.com/nixrajput"><img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" /></a>
<a href="https://linkedin.com/in/nixrajput"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
<a href="https://x.com/nixrajput07"><img src="https://img.shields.io/badge/X-000000?style=for-the-badge&logo=x&logoColor=white" alt="X" /></a>
<a href="https://instagram.com/nixrajput"><img src="https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white" alt="Instagram" /></a>
<a href="https://telegram.me/nixrajput"><img src="https://img.shields.io/badge/Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram" /></a>
<a href="mailto:nkr.nikhil.nkr@gmail.com"><img src="https://img.shields.io/badge/Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Email" /></a>

</div>

[ci]: https://github.com/nixrajput/portfolio-nextjs/actions/workflows/ci.yml
[lighthouse]: https://github.com/nixrajput/portfolio-nextjs/actions/workflows/lighthouse.yml
[site]: https://nixrajput.com
[repo]: https://github.com/nixrajput/portfolio-nextjs
[issues]: https://github.com/nixrajput/portfolio-nextjs/issues
[pulls]: https://github.com/nixrajput/portfolio-nextjs/pulls
[contributors]: https://github.com/nixrajput/portfolio-nextjs/graphs/contributors
[license]: https://github.com/nixrajput/portfolio-nextjs/blob/master/LICENSE
