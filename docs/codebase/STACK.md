# Technology Stack

> Mapped on 2026-12-21 against commit `8ca74df` (`main`) and updated on 2026-12-22 for the changes in pull request #275. "Resolved" versions come from `npm ls` after `npm ci`. Everything else is read from the files cited in each row. Items that could not be verified are marked `[TODO]`; items that depend on owner intent are marked `[ASK USER]`.

## Core Sections (Required)

### 1) Runtime Summary

| Area                | Value                                                                                                                                                                                                                                                                                                                                                                                                               | Evidence                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Primary language    | JavaScript (ES modules) for tooling and tests; TypeScript inside `.astro` and `.ts` files under Astro's `strict` preset; MDX for content; plain CommonJS JavaScript for the API function.                                                                                                                                                                                                                           | `package.json:5` (`"type": "module"`), `tsconfig.json:2`, `api/package.json:6` (`"type": "commonjs"`)        |
| Runtime + version   | Node.js >= 24 for the site and scripts; every workflow sets `node-version: 24`. The managed API function is pinned to `node:22` in the Azure Static Web Apps ("SWA") config. The mapping run used Node v26.15.1 and npm 11.21.3 on Windows and passed every gate. CI (Ubuntu, Node 24) was not run.                                                                                                                 | `package.json:9-12`, `.github/workflows/*.yml`, `public/staticwebapp.config.json:3`, `api/package.json:8-10` |
| Package manager     | npm. `packageManager` pins `npm@12.0.2`; there are two lockfiles (root and `api/`); `.npmrc` pins the public registry in both install roots.                                                                                                                                                                                                                                                                        | `package.json:55`, `.npmrc`, `api/.npmrc`, `scripts/check-lockfiles.mjs`                                     |
| Module/build system | Astro 7 static output (`astro check && astro build` writes `dist/`, then `scripts/apply-csp-hashes.mjs` rewrites the Content Security Policy ("CSP") header in `dist/staticwebapp.config.json`; Vite runs underneath). Tailwind CSS 4 is wired in through `@tailwindcss/vite`.                                                                                                                                      | `package.json:16`, `astro.config.mjs:102-132`, baseline build log (`[build] output: "static"`)               |
| Hosting target      | Azure Static Web Apps: prebuilt `dist/` plus a managed Azure Functions app from `api/`. The provisioning script defaults to the Free plan, and a read-only `az staticwebapp show` on 2026-12-22 reported that the production app is on the Free plan. A Vercel project also builds previews of this repository (see `INTEGRATIONS.md`); production responses carry the SWA header set, so SWA serves the live site. | `.github/workflows/deploy-swa.yml:53-62`, `scripts/setup-azure-swa.sh:44` (`SKU` default)                    |

### 2) Production Frameworks and Dependencies

Only five packages are in `dependencies`. Everything else is a `devDependency` because the site is built in CI and served as static files, so nothing from `node_modules` runs in production except the API function's own package.

| Dependency                  | Version                     | Role in system                                                                                                                                                                                         | Evidence                                                                           |
| --------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `astro`                     | `^7.1.1` (resolved 7.5.3)   | Static site generator: file-based routing, content collections (`glob` loader), image pipeline, `ClientRouter` view transitions.                                                                       | `package.json:34-40`, `src/content.config.ts`, `src/layouts/BaseLayout.astro:2,47` |
| `@astrojs/markdown-remark`  | `^7.2.1` (resolved 7.4.0)   | Supplies `unified()` for the custom Markdown processor. Declared directly because `astro.config.mjs` imports it and Astro requires it as a peer dependency (an exact version in 7.1, `^7.3.0` in 7.5). | `astro.config.mjs:3,86-92`, `package.json:35`                                      |
| `@astrojs/mdx`              | `^8.2.0` (resolved 8.2.0)   | MDX for posts and projects so content can import and render components.                                                                                                                                | `astro.config.mjs:103`, `src/content/blog/*.mdx`                                   |
| `@astrojs/sitemap`          | `^3.7.3` (resolved 3.7.8)   | Generates `sitemap-index.xml` and `sitemap-0.xml`; the filter removes `/search/`.                                                                                                                      | `astro.config.mjs:104-106`                                                         |
| `@astrojs/rss`              | `^4.0.19` (resolved 4.0.20) | Builds `/rss.xml` with an Atom self link.                                                                                                                                                              | `src/pages/rss.xml.js`                                                             |
| `@azure/functions` (`api/`) | `^4.16.5` (resolved 4.17.1) | Azure Functions v4 programming model (`app.http`) for the newsletter endpoint `GET/POST /api/subscribe`.                                                                                               | `api/package.json:15-17`, `api/src/functions/subscribe.js`                         |

Client runtime: there is no UI framework. Interactivity is vanilla TypeScript in 11 executable `<script>` blocks (components, the blog layout, and `src/pages/search.astro`; a twelfth `<script>` in `src/components/BaseHead.astro` only carries JSON-LD data) plus Astro's `ClientRouter`. Third-party browser services (Giscus, YouTube) are listed in `INTEGRATIONS.md`.

### 3) Development Toolchain

| Tool                                                                                        | Purpose                                                                                                                                         | Evidence                                                              |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Tailwind CSS 4.3.5, `@tailwindcss/vite` 4.3.5, `@tailwindcss/typography` 0.5.20             | Styling; design tokens live in an `@theme` block; `prose` styles for articles.                                                                  | `src/styles/global.css:1-2,10-46`, `package.json:41-54`               |
| TypeScript 5.9.3 and `@astrojs/check` 0.9.12                                                | Type diagnostics through `astro check`, which is the first half of `npm run build`.                                                             | `package.json:16`, `tsconfig.json`                                    |
| Prettier 3.10.3 with `prettier-plugin-astro` 0.14.1 and `prettier-plugin-tailwindcss` 0.8.1 | Formatting (the only formatter or linter configured).                                                                                           | `.prettierrc`, `.prettierignore`, `package.json:32`                   |
| `sharp` 0.35.6                                                                              | Image processing: Astro's image pipeline at build time and WebP optimization in the hero and figure generators.                                 | `scripts/generate-hero.mjs`, `scripts/generate-figures.mjs`           |
| `@shikijs/transformers` 4.8.2                                                               | `transformerStyleToClass` moves syntax-highlight colors into classes so the Content Security Policy ("CSP") can forbid inline styles.           | `astro.config.mjs:7-11,86-99`                                         |
| `reading-time` 1.5.0                                                                        | Reading-time labels on posts and in the search index.                                                                                           | `src/utils/readingTime.ts`, `src/pages/blog/[...slug].astro:3`        |
| `@azure/identity` 4.14.1                                                                    | `DefaultAzureCredential` for Azure OpenAI calls from the generators and the platform verifier (no API keys).                                    | `scripts/lib/azure-openai.mjs:11-38`                                  |
| `node:test` and `node:assert/strict` (built in)                                             | Test runner and assertions for `scripts/*.test.mjs` and `api/test/*.test.js`.                                                                   | `package.json:19-26`, `api/package.json:13`                           |
| GitHub Actions and Dependabot                                                               | CI/CD (build, test, deploy, scheduled publishing, generators, weekly verification) and weekly update PRs for npm (root and `api/`) and Actions. | `.github/workflows/*.yml`, `.github/dependabot.yml`                   |
| Impeccable (vendored skill v4.13.16) and its `postToolUse` hook                             | Design critique and live-edit tooling for coding agents; not part of the site build.                                                            | `.github/skills/impeccable/SKILL.md`, `.github/hooks/impeccable.json` |
| HyperFrames CLI 0.8.190 (invoked through `npx --yes`)                                       | Separate video-composition project that is not integrated into the site.                                                                        | `animations/cloud-signals/package.json`, `DESIGN.md` section 7        |

### 4) Key Commands

```bash
npm ci && npm ci --prefix api   # install both lockfile roots (CI does the same)
npm run dev                     # astro dev --host; http://localhost:4321 (does not serve /api)
npm run build # astro check && astro build, then CSP hashing -> dist/
npm run check:site              # post-build gate over dist/ (run after a build)
npm test                        # full gate: lockfiles, unit + API tests, build, check:site
npm run format                  # prettier --write over the maintained paths
npx prettier --check src api scripts .github/workflows .github/dependabot.yml astro.config.mjs package.json tsconfig.json public/site.webmanifest public/staticwebapp.config.json
```

No ESLint or other linter is configured (no config file and no dependency). Prettier, `astro check`, and `scripts/check-site.mjs` are the quality gates. `npm test` is defined at `package.json:21`.

### 5) Environment and Config

- Config sources: `package.json`, `astro.config.mjs`, `tsconfig.json`, `.prettierrc`, `src/consts.ts` (site title, social links, navigation, Giscus settings), `public/staticwebapp.config.json` (headers, redirect, 404 rewrite, API runtime), `.env.example`, GitHub Actions secrets and variables, and SWA application settings.
- Required env vars: none are required to build or run the site (`.env.example` says each variable enables one feature). Feature variables: `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_IMAGE_DEPLOYMENT`, `AZURE_OPENAI_CHAT_DEPLOYMENT` (required for `npm run figures`), `AZURE_OPENAI_API_VERSION` (optional); `KIT_API_KEY`, `KIT_FORM_ID`, `KIT_TAG_ID`, `ALLOWED_ORIGINS` (API function; `ALLOWED_ORIGINS` is required in production). The full catalog is in `INTEGRATIONS.md`.
- Local env loading: the `hero`, `figures`, and `verify:platform` scripts pass `--env-file-if-exists=.env.local --env-file-if-exists=.env` (`package.json:27-31`). `.gitignore` excludes `.env`, `.env.production`, and `*.local`.
- Deployment/runtime constraints: output is static only (no server rendering). The Free SWA plan allows 250 MB per app, 500 MB across all environments, 3 preview environments, and 15,000 files per Microsoft Learn (<https://learn.microsoft.com/azure/static-web-apps/plans> and <https://learn.microsoft.com/azure/static-web-apps/quotas>, retrieved 2026-12-22); the current build is about 68 MB (64.5 MiB; see `CONCERNS.md`), and `scripts/check-site.mjs` now fails when `dist/` passes 200,000,000 bytes or 12,000 files. The API function is configured for `node:22`; Microsoft Learn lists `node:20` and `node:22` as SWA API runtimes and does not list `node:24` (<https://learn.microsoft.com/azure/static-web-apps/languages-runtimes#api>, retrieved 2026-12-22).
- Containers: none. No Dockerfile, Compose file, or dev container is tracked (`git ls-files` check; the scan reports "CONTAINERS & ORCHESTRATION: none detected").
- Version-drift note `[TODO]`: local verification ran on Node 26, CI runs Node 24, and the API function is configured for Node 22 (production keeps its previous Node 20 setting until this change deploys). No `.nvmrc` or `.node-version` file exists to pin the local version.

### 6) Evidence

- `package.json`, `package-lock.json`, `api/package.json`, `api/package-lock.json`
- `astro.config.mjs`, `tsconfig.json`, `.prettierrc`, `.prettierignore`, `.npmrc`, `.gitignore`, `.env.example`
- `public/staticwebapp.config.json`
- `.github/workflows/azure-static-web-apps.yml`, `.github/workflows/deploy-swa.yml`
- `scripts/setup-azure-swa.sh`, `scripts/check-lockfiles.mjs`, `scripts/check-site.mjs`
- Terminal output: `npm ls --depth=0` (root and `api/`), the `npm test` baseline run on 2026-12-21, the `npm test` runs after the fixes on 2026-12-22, and a read-only `az staticwebapp show` query (plan only) on 2026-12-22

## Extended Sections (Optional)

### Version snapshot (declared range → resolved)

| Package                             | Declared  | Resolved |
| ----------------------------------- | --------- | -------- |
| `astro`                             | `^7.1.1`  | 7.5.3    |
| `@astrojs/markdown-remark`          | `^7.2.1`  | 7.4.0    |
| `@astrojs/mdx`                      | `^8.2.0`  | 8.2.0    |
| `@astrojs/rss`                      | `^4.0.19` | 4.0.20   |
| `@astrojs/sitemap`                  | `^3.7.3`  | 3.7.8    |
| `@astrojs/check`                    | `^0.9.9`  | 0.9.12   |
| `tailwindcss` / `@tailwindcss/vite` | `^4.1.7`  | 4.3.5    |
| `@tailwindcss/typography`           | `^0.5.16` | 0.5.20   |
| `typescript`                        | `^5.8.3`  | 5.9.3    |
| `prettier`                          | `^3.5.3`  | 3.10.3   |
| `prettier-plugin-astro`             | `^0.14.1` | 0.14.1   |
| `prettier-plugin-tailwindcss`       | `^0.8.1`  | 0.8.1    |
| `sharp`                             | `^0.35.3` | 0.35.6   |
| `@azure/identity`                   | `^4.13.1` | 4.14.1   |
| `@shikijs/transformers`             | `^4.3.1`  | 4.8.2    |
| `reading-time`                      | `^1.5.0`  | 1.5.0    |
| `@azure/functions` (`api/`)         | `^4.16.5` | 4.17.1   |

Dependency freshness (`npm outdated`) and `npm audit` are `[TODO]` from the maintainer machine: both fail there with a TLS handshake error against the npm registry. The resolved versions above come from the lockfiles, which were refreshed with `npm update` in CI on 2026-12-22 (the ranges did not need to change). GitHub's Dependabot alerts cover vulnerability status instead: 11 open on 2026-12-22 (down from 59 before the refresh), all in the root lockfile and all blocked upstream (see `CONCERNS.md`).
