# Architecture

> Mapped on 2026-12-21 against commit `8ca74df` (`main`) and updated on 2026-12-22 for the changes in pull request #275. Claims are traced to the files cited; unknowns are marked `[TODO]` and intent-dependent items `[ASK USER]`.

## Core Sections (Required)

### 1) Architectural Style

- Primary style: static site generation with content collections, a small serverless API, and CI-driven automation. It is layered by concern (content, routes, layouts, components, utilities) and has no runtime server beyond one Azure Static Web Apps ("SWA") managed Azure Functions app.
- Why this classification:
  - The build emits static HTML (`[build] output: "static"` in the baseline build log; `astro.config.mjs`), and 98 HTML pages are served from `dist/`.
  - Content is validated by collection schemas (`src/content.config.ts`) and turned into routes by `getStaticPaths` in `src/pages/**`.
  - The only server code is `api/src/functions/subscribe.js`.
  - Publishing, notification, image generation, and accuracy verification are GitHub Actions workflows that call Node scripts (`.github/workflows/*.yml`, `scripts/*.mjs`).
- Primary constraints:
  1. A strict Content Security Policy ("CSP") and security headers (`public/staticwebapp.config.json:23-33`) shape the code. At the end of `npm run build`, `scripts/apply-csp-hashes.mjs` replaces `'unsafe-inline'` in `script-src` and `style-src` with hashes of every inline script and style in `dist/`, so inline code runs only if the build emitted it. Syntax-highlight colors are emitted as classes (`astro.config.mjs:7-11`) and Markdown table alignment as a `data-align` attribute (`astro.config.mjs:59-80`), the reading-progress bar is CSS-only (`src/styles/global.css`), `assetsInlineLimit` is `0` (`astro.config.mjs:132`), and third-party embeds load only after a click.
  2. Anything paid or non-deterministic (AI images, LLM judgment) runs outside the page build and commits static results (`scripts/generate-hero.mjs` header; `README.md` "Auto-generating blog hero images").
  3. The SWA hosting model: static files plus a managed API that does not receive the public hostname, so the function relies on an explicit `ALLOWED_ORIGINS` list (`api/src/functions/subscribe.js:100-123`, `README.md` "Newsletter").

### 2) System Flow

Reader request:

```text
Browser -> SWA edge (headers, redirect, 404 rewrite from staticwebapp.config.json)
        -> static HTML/CSS/JS from dist/ (built by Astro from content collections)
        -> optional client behavior: theme toggle, /search.json search, click-to-load Giscus and YouTube,
           newsletter form -> /api/subscribe
```

Publishing and deployment:

```text
Commit MDX (draft: true|false) -> pull request, push to main, or a manual run of the workflow
  -> azure-static-web-apps.yml: validate (npm ci x2, node --check on the API, npm test) -> upload "site-dist"
  -> deploy-swa.yml (reusable): Entra ID OpenID Connect ("OIDC") login -> read the SWA deployment token at runtime
       -> Azure/static-web-apps-deploy (v1, pinned to a commit SHA; prebuilt dist/, api/, skip_app_build)
  -> notify-subscribers.yml (reusable, main pushes only): Kit broadcast for posts that just went live
Daily 11:00 UTC: publish-scheduled.yml flips due drafts (set-draft.mjs --publish-due) -> same test/deploy/notify chain
Push to main touching src/content/blog/**: generate-hero-images.yml -> Azure OpenAI via Entra ID -> commit "[skip ci]"
```

Newsletter signup:

```text
Form (src/components/NewsletterSignup.astro) -> POST /api/subscribe
  -> rate limit -> Origin allowlist -> JSON + 1 KiB body cap -> honeypot -> email check
  -> Kit API v4: create subscriber (inactive when a form id is set) -> add to form -> optional tag
  -> JSON { ok, message }
```

Chart accuracy (weekly):

```text
verify-copilot-platform.yml (Mondays 12:17 UTC) -> scripts/verify-copilot-platform.mjs
  -> official feeds, Learn/changelog pages, link checks, optional LLM judgment -> report artifact
  -> publish job: one draft PR on a fixed bot branch, or one issue
```

Evidence for each flow is cited in the tables below.

### 3) Layer/Module Responsibilities

| Layer or module                        | Owns                                                                                                                                                                                            | Must not own                                                                                                                                            | Evidence                                                                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content collections                    | Schemas for `blog` and `projects`; `heroAlt` is required when `heroImage` is set (same rule for `imageAlt`).                                                                                    | Presentation logic.                                                                                                                                     | `src/content.config.ts`                                                                                                                                                                                         |
| Pages                                  | Route generation, draft filtering, sorting, related posts (top 3 by shared tags, then recency), previous/next links, topic and tag indexes.                                                     | Reusable markup.                                                                                                                                        | `src/pages/blog/[...slug].astro:7-46`, `src/pages/index.astro:12-40`, `src/pages/tags/[tag].astro`                                                                                                              |
| Layouts                                | Document shell, skip link, `ClientRouter`; article chrome (table of contents, reading progress, related posts, comments, newsletter).                                                           | Collection queries.                                                                                                                                     | `src/layouts/BaseLayout.astro`, `src/layouts/BlogPost.astro`                                                                                                                                                    |
| Head and structured data               | Canonical URL, Open Graph, Twitter cards, JSON-LD `@graph` (`Person`, `WebSite` with `SearchAction`, `BlogPosting` for articles), no-flash theme script.                                        | Page-specific copy.                                                                                                                                     | `src/components/BaseHead.astro`                                                                                                                                                                                 |
| Components                             | Presentational UI with typed `Props`; MDX-embeddable `Screenshot`, `Figure`, `Diagram`, `Explain`, `Term`, `Video`, `YouTubeEmbed`.                                                             | Data fetching.                                                                                                                                          | `src/components/*.astro`                                                                                                                                                                                        |
| Client scripts                         | Progressive enhancement: theme, mobile menu, scroll-spy table of contents, search, newsletter form, comments loader, tooltips, lightbox, video.                                                 | Inline `style` attributes (the CSP sets `style-src-attr 'none'`) or `innerHTML` rendering of search data (checked at `scripts/check-site.mjs:683-685`). | `src/pages/search.astro:74-`, `src/components/*.astro` `<script>` blocks                                                                                                                                        |
| Utilities                              | `slugify`, curated `TOPICS` (a hub appears only when it has published matches), `readingTimeLabel`.                                                                                             | I/O.                                                                                                                                                    | `src/utils/*.ts`                                                                                                                                                                                                |
| Derived build outputs                  | `/rss.xml`, `/search.json` (one copy of each unique token per post), sitemap.                                                                                                                   | Draft content.                                                                                                                                          | `src/pages/rss.xml.js`, `src/pages/search.json.ts:21-27`, `astro.config.mjs:104-106`                                                                                                                            |
| API function                           | The only server boundary: abuse controls, input validation, the Kit adapter, JSON responses.                                                                                                    | Provider secrets in responses; imports from `src/`.                                                                                                     | `api/src/functions/subscribe.js`                                                                                                                                                                                |
| Content and release tooling            | Hero and figure generation, draft toggling, subscriber notification, post-build gate, CSP hashing, lockfile provenance check.                                                                   | Running during `astro build`.                                                                                                                           | `scripts/generate-hero.mjs`, `scripts/generate-figures.mjs`, `scripts/set-draft.mjs`, `scripts/notify-subscribers.mjs`, `scripts/check-site.mjs`, `scripts/apply-csp-hashes.mjs`, `scripts/check-lockfiles.mjs` |
| Standalone chart and evidence pipeline | A static page with two embedded JSON blocks (`catalog-data`, `enrichment-data`) plus three ES modules shared with Node scripts; weekly verification that reports and proposes but never merges. | Astro/Tailwind processing (the folder is copied verbatim).                                                                                              | `public/copilot-agentic-platform/*`, `scripts/copilot-lifecycle.mjs:24-39`, `scripts/lib/platform-*.mjs`                                                                                                        |
| CI/CD                                  | Build once, deploy through a reusable workflow, chain notification, scheduled publishing, bot-authored commits and pull requests.                                                               | Long-lived Azure credentials (OIDC only).                                                                                                               | `.github/workflows/*.yml`                                                                                                                                                                                       |

### 4) Reused Patterns

| Pattern                                 | Where found                                                                                                                                                                                                                                                                         | Why it exists                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Draft filter on every collection read   | `src/pages/index.astro:12`, `src/pages/rss.xml.js:6`, `src/pages/search.json.ts:31`, `src/pages/blog/[...slug].astro:8` (11 `getCollection("blog"` call sites in all)                                                                                                               | Drafts never reach pages, feeds, or the search index.                                                            |
| Idempotent re-binding of client scripts | `data-bound` guards plus `astro:after-swap` listeners (`src/components/NewsletterSignup.astro`, `ThemeToggle.astro`, `src/pages/search.astro`); `AbortController` cleanup (`src/components/Header.astro:237-244`, `src/layouts/BlogPost.astro:250+`); Giscus uses `astro:page-load` | Astro's `ClientRouter` swaps the DOM without a full reload, so listeners must be re-attached safely.             |
| Dependency injection for I/O            | `fetcher`, `runner`, `git`, `fetchImpl`, `sleep`, `now`, `log` parameters in `scripts/lib/platform-*.mjs` and `scripts/notify-subscribers.mjs`                                                                                                                                      | Lets CI, laptops, and unit tests share one code path without network access.                                     |
| Reusable workflows                      | `.github/workflows/deploy-swa.yml:7-13`, `.github/workflows/notify-subscribers.yml:11-39`                                                                                                                                                                                           | Bot pushes made with `GITHUB_TOKEN` do not trigger other workflows, so deploy and notify are chained explicitly. |
| Build once, deploy an artifact          | `site-dist` artifact uploaded by `validate`, `publish-scheduled`, and `publish-post`; downloaded by `deploy-swa.yml`                                                                                                                                                                | The site is built and tested once per run.                                                                       |
| Post-build invariant gate               | `scripts/check-site.mjs` (HTML structure, accessibility, canonical URLs, JSON-LD, CSP `frame-src` and inline-code hashes, search budget, `dist/` size and file-count budget, source-level assertions on `Term.astro` and `Header.astro`)                                            | Encodes accessibility, SEO, and security rules as failing checks.                                                |
| Fingerprinted evidence fixtures         | `scripts/fixtures/copilot-lifecycle-sources.json`, `scripts/fixtures/copilot-preview-inventory.json`, `fingerprint()` in `scripts/copilot-lifecycle.mjs:21-22`                                                                                                                      | Detects source drift without auto-approving it.                                                                  |
| Least-privilege, secretless deployment  | OIDC federated credentials plus a custom role that can only read one SWA's deployment token (`scripts/setup-azure-swa.sh`, `README.md` "Deploying to Azure Static Web Apps")                                                                                                        | No long-lived deployment secret is stored in GitHub.                                                             |
| Safe-by-default automation              | Modes `dry-run`, `draft`, `send`; duplicate detection by broadcast description `Blog post: <slug>`; a three-post cap per run (`scripts/notify-subscribers.mjs:29-33`); the verify workflow never merges or pushes to `main`                                                         | Limits the blast radius of an automation mistake.                                                                |

### 5) Known Architectural Risks

- Frontmatter is parsed by hand outside Astro. The `draft` flag now goes through one shared helper (`scripts/lib/frontmatter.mjs`, used by `scripts/lib/posts.mjs`, `scripts/set-draft.mjs`, and `scripts/notify-subscribers.mjs`), which ignores a trailing YAML comment and treats any value that is not a YAML boolean as not publishable. Other fields (title, description, tags, hero fields) are still read or patched with regular expressions in several scripts. See `CONCERNS.md`.
- The API's rate limiter is per function instance and in memory (`api/src/functions/subscribe.js:11-13`), so it does not hold across instances.
- The standalone chart lives outside the Astro pipeline: not type-checked, not formatted by `npm run format`, and parsed by regex when scripts read its inline JSON (`scripts/copilot-lifecycle.mjs:24-39`).
- `scripts/check-site.mjs` is tightly coupled to rendered markup and contains hard-coded exceptions (one post slug at line 474 and a fixed list of date-formatter files at line 725).
- Hero-image commits use `[skip ci]` and `GITHUB_TOKEN`, so they do not redeploy; the live site can lag the repository until the next deploy, which can now be started from the Actions tab (`workflow_dispatch` at `.github/workflows/azure-static-web-apps.yml:11`; `README.md:317-320`).
- `astro dev` does not serve `/api`; local testing of the function needs the SWA CLI after a build (`README.md` "Newsletter").

### 6) Evidence

- `astro.config.mjs`, `src/content.config.ts`, `src/layouts/BaseLayout.astro`, `src/layouts/BlogPost.astro`, `src/components/BaseHead.astro`
- `src/pages/index.astro`, `src/pages/blog/[...slug].astro`, `src/pages/search.astro`, `src/pages/search.json.ts`, `src/pages/rss.xml.js`
- `src/utils/topics.ts`, `src/utils/tags.ts`
- `api/src/functions/subscribe.js`, `public/staticwebapp.config.json`
- `.github/workflows/azure-static-web-apps.yml`, `deploy-swa.yml`, `notify-subscribers.yml`, `publish-scheduled.yml`, `publish-post.yml`, `generate-hero-images.yml`, `generate-post-figures.yml`, `verify-copilot-platform.yml`
- `scripts/notify-subscribers.mjs`, `scripts/set-draft.mjs`, `scripts/lib/frontmatter.mjs`, `scripts/lib/posts.mjs`, `scripts/check-site.mjs`, `scripts/copilot-lifecycle.mjs`, `scripts/lib/platform-verify.mjs`
- `README.md` (deployment, newsletter, hero, figures, platform-verification sections)

## Extended Sections (Optional)

### Workflow topology

| Workflow                      | Trigger                                                                                 | Job permissions                                                                                       | Concurrency group         | Output                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------- |
| `azure-static-web-apps.yml`   | Push to `main`; pull requests to `main` (opened, synchronize, reopened, closed); manual | Top level `contents: read`; deploy adds `id-token: write` and `pull-requests: write`                  | none                      | Validate, deploy (same-repo, non-Dependabot PRs and `main`), notify, close preview |
| `deploy-swa.yml`              | `workflow_call` (`ref`)                                                                 | `contents: read`, `id-token: write`, `pull-requests: write`                                           | n/a                       | Upload to SWA from the `site-dist` artifact                                        |
| `notify-subscribers.yml`      | `workflow_call` (`before`, `after`); `workflow_dispatch` (`slug`, `mode`)               | `contents: read`                                                                                      | `notify-subscribers`      | Kit broadcast(s) and a step summary                                                |
| `publish-scheduled.yml`       | Cron `0 11 * * *`; manual                                                               | `update`: `contents: write`; deploy as above                                                          | `publish-post` (shared)   | Commit to `main`, deploy, notify                                                   |
| `publish-post.yml`            | Manual (`slug`, `state`)                                                                | `update`: `contents: write`; deploy as above                                                          | `publish-post` (shared)   | Commit to `main`, deploy, notify when going live                                   |
| `generate-hero-images.yml`    | Push to `main` touching `src/content/blog/**`; manual                                   | `contents: write`, `id-token: write`                                                                  | `generate-hero-images`    | WebP files and frontmatter, committed with `[skip ci]`                             |
| `generate-post-figures.yml`   | Manual only                                                                             | `contents: write`, `id-token: write`                                                                  | `generate-post-figures`   | Figure WebP files and MDX edits, committed with `[skip ci]`                        |
| `verify-copilot-platform.yml` | Cron `17 12 * * 1`; manual                                                              | `verify`: `contents: read`, `id-token: write`; `publish`: `contents`, `pull-requests`, `issues` write | `verify-copilot-platform` | Report artifact (30 days), one draft PR or one issue                               |

Only `verify-copilot-platform.yml` sets `timeout-minutes` (45 for `verify`, 10 for `publish`). GitHub-owned actions are referenced by major-version tag (`actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`). The two Azure actions, `azure/login` and `Azure/static-web-apps-deploy`, are pinned to commit SHAs with the release tag in a trailing comment.

### Newsletter API request pipeline (order in `handler`)

1. `GET` returns `{ available, message }` and exits.
2. Every `POST` first consumes a rate-limit slot: 5 per 10 minutes per client address, at most 1,000 tracked clients, in-memory (`subscribe.js:8-13`).
3. A missing or non-allowlisted `Origin` returns 403. The allowlist is `ALLOWED_ORIGINS` plus the forwarded host headers.
4. Content type must start with `application/json` (415); `content-length` and the streamed body are capped at 1,024 bytes (413).
5. A filled honeypot field (`website`) returns a fake success so bots learn nothing.
6. The email must be at most 254 characters and match a basic pattern (400).
7. Without `KIT_API_KEY` the function returns 501 ("not available yet").
8. Kit calls: create the subscriber (state `inactive` when `KIT_FORM_ID` is set so Kit can send its confirmation email), add to the form, optionally add the tag. Each call has a 10-second timeout and there are no retries.

### Platform chart data flow

`public/copilot-agentic-platform/index.html` embeds `catalog-data` and `enrichment-data` as JSON. `releases.js` applies reviewed lifecycle verdicts before the page builds counts and filters; `roadmap.js` holds Microsoft 365 Roadmap records; `preview-audit.js` records scoped Preview decisions. Node scripts import the three modules directly and read the two JSON blocks with a regex (`scripts/copilot-lifecycle.mjs:24-39`). A development-only Vite middleware serves `/copilot-agentic-platform` as `/copilot-agentic-platform/index.html` in `astro dev` to match SWA's directory-index behavior (`astro.config.mjs:111-129`, tested in `scripts/dev-routing.test.mjs`).
