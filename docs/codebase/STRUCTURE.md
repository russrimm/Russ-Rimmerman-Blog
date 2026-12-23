# Codebase Structure

> Mapped on 2026-12-21 against commit `8ca74df` (`main`) and updated on 2026-12-22 for the changes in pull request #275. Counts come from `git ls-files`, directory listings, and the built `dist/` folder of the baseline `npm test` run. Unknowns are marked `[TODO]`; intent-dependent items are marked `[ASK USER]`.

## Core Sections (Required)

### 1) Top-Level Map

| Path                        | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Evidence                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `src/`                      | All site source: `pages/` (16 route files), `layouts/` (2), `components/` (23 `.astro`), `content/` (33 blog posts and 4 projects, all `.mdx`), `assets/` (images and video imported by content), `styles/global.css`, `utils/` (4 `.ts`), `consts.ts`, `content.config.ts`, `env.d.ts`.                                                                                                                                                                                                                                        | `git ls-files src`, `src/content.config.ts`                        |
| `public/`                   | Static files copied verbatim into `dist/`: Azure Static Web Apps ("SWA") config, icons, Open Graph image, `robots.txt`, `site.webmanifest`, and the standalone chart `copilot-agentic-platform/` (4 files: `index.html` plus three data modules).                                                                                                                                                                                                                                                                               | `public/`, `README.md` ("Copilot platform chart roadmap evidence") |
| `api/`                      | SWA managed Functions app: `api/src/functions/subscribe.js`, `api/test/subscribe.test.js`, and its own `package.json`, lockfile, `.npmrc`, and `host.json`. Excluded from the root TypeScript project.                                                                                                                                                                                                                                                                                                                          | `api/`, `tsconfig.json:12`                                         |
| `scripts/`                  | Node ESM tooling: generators (`generate-hero.mjs`, `generate-figures.mjs`), gates (`check-site.mjs`, `check-lockfiles.mjs`), the post-build Content Security Policy ("CSP") hashing step (`apply-csp-hashes.mjs`), publishing (`set-draft.mjs`, `notify-subscribers.mjs`), platform verification (`verify-copilot-platform.mjs`, `publish-platform-report.mjs`, `copilot-lifecycle.mjs`, `copilot-releases-report.mjs`), `lib/` (12 shared modules), `fixtures/` (2 JSON files), `*.test.mjs` suites, and `setup-azure-swa.sh`. | `scripts/`                                                         |
| `.github/`                  | `workflows/` (8), `agents/` (7 custom agents), `skills/` (4 skills; `impeccable` is vendored, 62 files), `hooks/impeccable.json`, `ISSUE_TEMPLATE/` (2), `dependabot.yml`, `SECURITY.md`, and `copilot-instructions.md`.                                                                                                                                                                                                                                                                                                        | `.github/`                                                         |
| `.impeccable/`              | Design-tool state: `design.json` (sidecar of `DESIGN.md`), `critique/` (4 dated critique snapshots), `live/config.json` (live-edit scope).                                                                                                                                                                                                                                                                                                                                                                                      | `.impeccable/`                                                     |
| `animations/cloud-signals/` | Standalone HyperFrames composition (HTML and animation to MP4) with its own `package.json`. Not integrated into the site.                                                                                                                                                                                                                                                                                                                                                                                                       | `animations/cloud-signals/package.json`, `DESIGN.md` section 7     |
| `docs/`                     | `audits/` (one dated product and engineering audit) and `codebase/` (these documents).                                                                                                                                                                                                                                                                                                                                                                                                                                          | `docs/`                                                            |
| Root files                  | `README.md`, `PRODUCT.md`, `DESIGN.md`, `LICENSE.md`, `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `.prettierrc`, `.prettierignore`, `.npmrc`, `.gitignore`, `.env.example`.                                                                                                                                                                                                                                                                                                                       | repository root                                                    |

### 2) Entry Points

- Main runtime entry: none declared. The deployed runtime is the static `dist/` output. Routes are the files under `src/pages/`; `npm run dev` and `npm run build` run the Astro CLI (`package.json:14-16`).
- Secondary entry points:
  - `api/src/functions/subscribe.js` registers HTTP function `subscribe` (route `/api/subscribe`, methods `GET` and `POST`, `authLevel: "anonymous"`).
  - CLI scripts in `scripts/`: `generate-hero.mjs`, `generate-figures.mjs`, `set-draft.mjs`, `notify-subscribers.mjs`, `verify-copilot-platform.mjs`, `publish-platform-report.mjs`, `copilot-releases-report.mjs`, `check-site.mjs`, `check-lockfiles.mjs`, `apply-csp-hashes.mjs`, and `setup-azure-swa.sh`.
  - Eight GitHub Actions workflows (see `ARCHITECTURE.md`).
- How entry is selected: `package.json` scripts; `api/package.json` sets `"main": "src/functions/*.js"`; the deploy step passes `api_location: "api"` and `app_location: "dist"` with `skip_app_build: true` (`.github/workflows/deploy-swa.yml:59-62`).

### 3) Module Boundaries

| Boundary                                     | What belongs here                                                                                                    | What must not be here                                                                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/content/**` and `src/content.config.ts` | Posts and projects (frontmatter plus MDX body) and the Zod schemas that validate them.                               | Layout or business logic. A `heroImage` without `heroAlt` is rejected by the schema (`src/content.config.ts:20-28`).                                                                      |
| `src/pages/`                                 | Routes, `getStaticPaths`, collection queries (`getCollection`), and per-page SEO props.                              | Reusable UI. No component under `src/components/` calls `getCollection`; only pages do (11 call sites).                                                                                   |
| `src/layouts/`                               | Document shell (`BaseLayout.astro`) and article chrome (`BlogPost.astro`).                                           | Collection queries.                                                                                                                                                                       |
| `src/components/`                            | Presentational `.astro` components with a typed `Props` interface and, where needed, a co-located client `<script>`. | Data fetching from collections.                                                                                                                                                           |
| `src/utils/`                                 | Pure helpers: `slugify`, topic curation (`TOPICS`, `getTopicPosts`), `readingTimeLabel`, icons.                      | DOM access and I/O.                                                                                                                                                                       |
| `src/consts.ts`                              | Site-wide constants: title, author, social links, navigation, chart promo, Giscus settings.                          | Secrets. It holds only public identifiers.                                                                                                                                                |
| `api/`                                       | Server-side request handling for the newsletter signup.                                                              | Imports from `src/`; browser code. The root `tsconfig.json` excludes `api`.                                                                                                               |
| `scripts/`                                   | Node-only tooling. Content is read directly from the filesystem, not through Astro collections.                      | Anything the site build imports. The README states generators run locally or in CI, never at page-build time.                                                                             |
| `public/copilot-agentic-platform/`           | The standalone chart page and its reviewed data modules.                                                             | Astro or Tailwind features: the folder is copied verbatim, so the page carries its own inline HTML, CSS, and JavaScript.                                                                  |
| `.github/workflows/`                         | Orchestration (triggers, permissions, deploy chaining).                                                              | Long-lived credentials (Entra ID OpenID Connect ("OIDC") is used). Note that `generate-hero-images.yml` holds substantial inline shell (lines 92-157) rather than delegating to a script. |

### 4) Naming and Organization Rules

- File naming:
  - Components: PascalCase `.astro` (`PostCard.astro`, `NewsletterSignup.astro`).
  - Utilities: camelCase `.ts` (`readingTime.ts`, `topics.ts`).
  - Scripts, workflows, and content slugs: kebab-case (`set-draft.mjs`, `publish-scheduled.yml`, `starting-a-new-blog.mdx`). A post's slug is its filename without the extension.
  - Tests: `*.test.mjs` beside the scripts they cover; API tests in `api/test/*.test.js`.
  - Dated records: ISO-date prefixes (`docs/audits/2026-07-31-product-engineering-audit.md`, `.impeccable/critique/2026-12-15T22-23-41Z__src-pages.md`).
- Directory organization: layer-based under `src/` (pages, layouts, components, utils, content). Shared script modules live in `scripts/lib/`.
- Asset layout (verified for all 33 posts): the hero is `src/assets/blog/<slug>.webp`, referenced as `heroImage: ../../assets/blog/<slug>.webp`; in-post images live in `src/assets/blog/<slug>/`. Project images live in `src/assets/projects/<project>/`. The author photo is `src/assets/author/headshot.jpg`.
- Import aliasing: `@/*` resolves to `src/*` (`tsconfig.json:7-9`). Frontmatter image fields must be relative paths (`../../assets/...`) because they pass through Astro's `image()` schema; MDX body imports use `@/assets/...` (all 227 asset imports in blog posts and all 22 in projects).

### 5) Evidence

- `git ls-files` (511 tracked files) and directory listings of `src/`, `scripts/`, `.github/`, `public/`, `api/`
- `tsconfig.json`, `astro.config.mjs`, `package.json`, `api/package.json`
- `src/content.config.ts`, `src/consts.ts`, `src/pages/blog/[...slug].astro`
- `.github/workflows/deploy-swa.yml`, `.github/workflows/generate-hero-images.yml`
- Terminal output: baseline `npm test` run (97 pages built; `check:site` passed for 98 HTML pages including the copied chart page)

## Extended Sections (Optional)

### Route map (from the built `dist/`)

| Route                                                              | Source                                                              | Pages  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- | ------ |
| `/`                                                                | `src/pages/index.astro`                                             | 1      |
| `/blog/` and `/blog/<slug>/`                                       | `src/pages/blog/index.astro`, `src/pages/blog/[...slug].astro`      | 1 + 33 |
| `/topics/` and `/topics/<topic>/`                                  | `src/pages/topics/*`, curated in `src/utils/topics.ts`              | 1 + 8  |
| `/tags/` and `/tags/<tag>/`                                        | `src/pages/tags/*`, one page per distinct tag slug                  | 1 + 42 |
| `/projects/` and `/projects/<slug>/`                               | `src/pages/projects/*`                                              | 1 + 4  |
| `/about/`, `/contact/`, `/privacy/`, `/search/`, `/404`            | matching files in `src/pages/`                                      | 5      |
| `/copilot-agentic-platform/`                                       | `public/copilot-agentic-platform/index.html` (copied, not rendered) | 1      |
| `/rss.xml`, `/search.json`, `/sitemap-index.xml`, `/sitemap-0.xml` | `rss.xml.js`, `search.json.ts`, `@astrojs/sitemap`                  | feeds  |

That is 98 HTML pages. The 42 tag slugs have no collisions (checked against `src/utils/tags.ts`).

### Generated versus source boundaries

| Path                                                                                     | Status                                                                                                                                                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dist/`, `.astro/`, `node_modules/`, `.env*`, `*.local`                                  | Generated or local; ignored by Git (`.gitignore`).                                                                                                           |
| `src/assets/blog/<slug>.webp` and `src/assets/blog/<slug>/figure-*.webp`                 | Generated by `npm run hero` (all 33 heroes) and `npm run figures` (three figure files so far, in the TestPilot post folder), then committed as static files. |
| `.github/skills/impeccable/**`                                                           | Vendored third-party skill (v4.13.16, 62 files). Updated by replacing the folder (see commits "Update Impeccable skill to v4.13.16"), not hand-edited.       |
| `scripts/fixtures/*.json`                                                                | Reviewed fingerprints and inventories that tests compare against; regenerate only through the documented `copilot-releases-report.mjs` flags.                |
| `public/copilot-agentic-platform/*.js`                                                   | Reviewed data snapshots (roadmap, releases, preview audit) imported by both the page and the scripts.                                                        |
| `animations/**/.hyperframes/`, `.thumbnails/`, `renders/`, `.impeccable/hook.cache.json` | Local caches; ignored by Git.                                                                                                                                |

### Size by area (tracked text files, measured 2026-12-21 at commit `8ca74df`)

Line counts use newline-delimited lines in tracked text files and exclude lockfiles. They differ from the scan script's 37,063-line total because the scan counts a narrower set of file types. The table was not re-measured after the 2026-12-22 fixes, which add `scripts/lib/frontmatter.mjs`, `scripts/content-scripts.test.mjs`, and `.github/SECURITY.md` and rewrite part of the hero workflow.

| Area                                                        | Text files | Lines  | Notes                                                      |
| ----------------------------------------------------------- | ---------- | ------ | ---------------------------------------------------------- |
| `.github/skills/impeccable` (vendored)                      | 59         | 20,088 | Largest text area; not authored in this repo.              |
| `src/content/blog`                                          | 33         | 12,167 | Content.                                                   |
| `scripts` + `scripts/lib` + `scripts/fixtures`              | 29         | 10,782 | Tooling, tests, and fixtures.                              |
| `public/copilot-agentic-platform`                           | 4          | 3,073  | `index.html` is 566,708 bytes in 1,767 lines (long lines). |
| `src/components` + `pages` + `layouts` + `styles` + `utils` | 46         | 5,005  | Site application code.                                     |
| `.github/workflows`                                         | 8          | 966    | CI/CD and automation.                                      |
| `api`                                                       | 4          | 949    | Function plus tests.                                       |

Binary assets: 252 tracked files totaling about 53 MB (`src/assets` is 247 files and 48.7 MB). No Git LFS configuration exists (no `.gitattributes`).
