# Coding Conventions

> Mapped on 2026-12-21 against commit `8ca74df` (`main`) and updated on 2026-12-22 for the changes in pull request #275. Rules below are observed in the files cited (checked across 10+ files where a pattern is claimed) or stated in `.github/copilot-instructions.md`. Unknowns are marked `[TODO]`; intent-dependent items are marked `[ASK USER]`.

## Core Sections (Required)

### 1) Naming Rules

| Item                | Rule                                                                                                                                                     | Example                                                                               | Evidence                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Components          | PascalCase `.astro` files; 19 of 23 declare a typed `interface Props`.                                                                                   | `PostCard.astro`, `NewsletterSignup.astro`                                            | `src/components/*.astro`                                               |
| Utilities and types | camelCase `.ts` files; PascalCase interfaces and type names; camelCase functions with verb-first names.                                                  | `readingTime.ts`, `TopicDef`, `getTopicPosts`, `postMatchesTopic`                     | `src/utils/*.ts`                                                       |
| Scripts, workflows  | kebab-case file names; scripts are `.mjs` ES modules; tests are `*.test.mjs`.                                                                            | `set-draft.mjs`, `publish-scheduled.yml`, `notify-subscribers.test.mjs`               | `scripts/`, `.github/workflows/`                                       |
| Content files       | kebab-case slugs. The slug is the filename without the extension and becomes `/blog/<slug>/`.                                                            | `starting-a-new-blog.mdx`                                                             | `src/content/blog/`, `src/pages/blog/[...slug].astro:10`               |
| Constants/env vars  | `SCREAMING_SNAKE_CASE` for module constants and environment variables. `data-*` attributes (kebab-case) are the hooks between markup and client scripts. | `SITE_TITLE`, `MAX_BODY_BYTES`, `KIT_API_KEY`, `data-newsletter`, `data-term-trigger` | `src/consts.ts`, `api/src/functions/subscribe.js:6-10`, `.env.example` |
| Private members     | No convention: authored code has no classes and no `#` private fields. A leading underscore only marks an unused parameter.                              | `_response` in a Vite middleware                                                      | `astro.config.mjs:115`                                                 |

### 2) Formatting and Linting

- Formatter: Prettier 3 with `.prettierrc` (80 columns, 2-space indent, double quotes, semicolons, `trailingComma: "es5"`, `arrowParens: "avoid"`, `endOfLine: "auto"`), plus `prettier-plugin-astro` (an `.astro` parser override) and `prettier-plugin-tailwindcss` (sorts utility classes).
- Scope: `npm run format` covers `src api scripts .github/workflows .github/dependabot.yml astro.config.mjs package.json tsconfig.json public/site.webmanifest public/staticwebapp.config.json` (`package.json:32`). `.prettierignore` excludes `.astro`, `.vscode`, `dist`, `node_modules`, `package-lock.json`, and `src/content`, so post frontmatter and MDX bodies are not auto-formatted. The chart under `public/copilot-agentic-platform/` is not in the format list; the README gives a manual Prettier command for its data files.
- Linter: none. There is no ESLint config or dependency. Type diagnostics come from `astro check` (strict preset plus `strictNullChecks`; baseline run: 0 errors, 0 warnings, 2 hints, both in `scripts/copilot-platform-verify.test.mjs`). Structural rules are enforced after the build by `scripts/check-site.mjs`.
- Most relevant enforced rules (all in `scripts/check-site.mjs` unless noted):
  1. Exactly one `<h1>` per page, no skipped heading levels, and one banner, main, and footer landmark.
  2. Internal links use canonical trailing-slash paths and every target and `#anchor` must exist, in built pages and in MDX source links.
  3. Every `<img>` has `alt` and intrinsic `width`/`height`; `heroAlt` is required whenever `heroImage` is set (`src/content.config.ts:20-28`).
  4. Date formatting is pinned to UTC, and the set of files allowed to format dates is fixed (`check-site.mjs:725-728`).
  5. Generated CSS must contain a visible `:focus-visible` style, the reduced-motion override, and print safeguards; source may not use `placeholder:text-ink-400` (contrast).
  6. Required security headers and Content Security Policy ("CSP") directives must exist, `script-src` and `style-src` must not allow `'unsafe-inline'` and must carry a hash for every inline script and style on every page (the hashes are written at the end of `npm run build` by `scripts/apply-csp-hashes.mjs`), third-party embed origins must be in `frame-src`, and `/_astro/*` must have immutable cache headers.
  7. The gzipped search index must stay at or under 200 KiB (`check-site.mjs:662`).
  8. Lockfile provenance: `scripts/check-lockfiles.mjs` fails if a lockfile contains an internal package-feed URL or an install root lacks a sibling `.npmrc` pinning the public registry.
  9. The built `dist/` folder must stay at or under 200,000,000 bytes and 12,000 files. The Azure Static Web Apps ("SWA") Free plan allows 250 MB and 15,000 files per app, so the gate trips before a deploy does (`check-site.mjs:834-852`).
  10. No built page may contain an inline `style` attribute, because the CSP sets `style-src-attr 'none'` and the browser drops it (`check-site.mjs:299-308`). Markdown table alignment arrives as `data-align`, set by `tableCellAlignment` in `astro.config.mjs` and styled in `src/styles/global.css`.
- Run commands: `npm run format`; `npx prettier --check <paths from package.json:32>` (read-only; it passed on 2026-12-21 and again on 2026-12-22 after the fixes); `npm run build`; `npm run check:site`; `npm test`.

### 3) Import and Module Conventions

- Import grouping/order: no enforced rule. Observed order in pages: framework or `astro:*` imports, then `@/layouts`, `@/components`, `@/utils`, then `@/consts` (`src/pages/index.astro:2-10`).
- Alias vs relative: `@/*` maps to `src/*` (`tsconfig.json:7-9`) and is used throughout `src`. Scripts and tests use relative imports and the `node:` prefix for built-ins. Frontmatter image fields must be relative paths because they pass through Astro's `image()` schema (`heroImage: ../../assets/blog/<slug>.webp` in all 33 posts); MDX body imports use `@/assets/...` (all 227 asset imports in blog posts and all 22 in projects).
- Public exports/barrels: none. There are no `index.ts` re-export files under `src`.
- Module formats: ES modules everywhere except `api/`, which is CommonJS (`require("@azure/functions")`) with `"main": "src/functions/*.js"`.
- MDX posts import components at the top and write JSX components starting at column 0. Tooling depends on that layout: `scripts/lib/posts.mjs` only tracks components at column 0 when inserting figures (`posts.mjs:91-95`).

### 4) Error and Logging Conventions

- Error strategy by layer:
  - Build and components: fail fast. Collection schemas reject bad frontmatter, and `YouTubeEmbed.astro:20` throws for an invalid video ID.
  - API: never throws to the browser. Every branch returns JSON `{ ok, message }` with an HTTP status, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff`; upstream failures map to generic messages and only the status or first error code is logged (`api/src/functions/subscribe.js:313-322`, `context.warn`/`context.error`).
  - CLI scripts: `main().catch(error => { console.error(error.message); process.exitCode = 1; })` (`scripts/set-draft.mjs`, `scripts/notify-subscribers.mjs`) or a shared `fail()` that prints and exits 1 (`scripts/lib/azure-openai.mjs:15-18`).
  - Generators degrade instead of crashing a batch: `requestChatJson` returns `null` on any failure so callers use their fallback (`requestChatJson`, `scripts/lib/azure-openai.mjs:73`).
  - Client scripts: `try`/`catch` with a visible status line in a `role="status"` `aria-live="polite"` region (`src/components/NewsletterSignup.astro`, `src/components/Comments.astro`).
- Logging style: `console.*` in scripts; `context.error`/`context.warn` in the Function; workflow annotations (`::error::`, `::warning::`) and `$GITHUB_STEP_SUMMARY` in Actions. No structured-logging library and no required context fields `[TODO]`.
- Sensitive-data handling: the SWA deployment token is masked with `::add-mask::` (`.github/workflows/deploy-swa.yml:47`); the Kit key is read from the environment and never returned; broadcast HTML is escaped (`escapeHtml` in `scripts/notify-subscribers.mjs`); JSON-LD escapes `<` (`src/components/BaseHead.astro`); search results are built with DOM APIs, not `innerHTML`, and link targets are constrained to same-origin `/blog/` paths (`src/pages/search.astro`, `articleUrl`).

### 5) Testing Conventions

- Test file naming/location: `scripts/*.test.mjs` beside the scripts they cover; `api/test/*.test.js` for the Function.
- Mocking strategy norm: inject the dependency (`fetchImpl`, `fetcher`, `runner`, `git`, `now`, `sleep`) or replace `global.fetch` and restore it in `afterEach`; no mocking framework. Details are in `TESTING.md`.
- Coverage expectation: none declared and no coverage tool configured `[TODO]` `[ASK USER]`.

### 6) Evidence

- `.prettierrc`, `.prettierignore`, `tsconfig.json`, `package.json`
- `src/components/*.astro`, `src/utils/*.ts`, `src/consts.ts`, `src/content.config.ts`, `src/pages/index.astro`
- `scripts/check-site.mjs`, `scripts/check-lockfiles.mjs`, `scripts/lib/azure-openai.mjs`, `scripts/lib/posts.mjs`, `scripts/lib/frontmatter.mjs`
- `api/src/functions/subscribe.js`, `.github/workflows/deploy-swa.yml`
- `src/content/blog/testpilot-same-agent-four-platforms.mdx` (representative frontmatter and imports)
- `.github/copilot-instructions.md`

## Extended Sections (Optional)

### Content and writing conventions (from `.github/copilot-instructions.md`)

This repository is public, so these rules are treated as hard gates.

- US English everywhere (prose, headings, alt text, frontmatter, comments, commit messages) (`.github/copilot-instructions.md:47`).
- Expand acronyms on first mention in a post, with the short form in quotes. API is the exception: it is always "API" (`.github/copilot-instructions.md:54`). Use official product names exactly.
- Tone: describe behavior and impact, never criticize a product, a product group, or a competitor, and state previews and limitations as facts with a workaround.
- Sanitize before publishing: no secrets, tenant or subscription IDs, resource names, internal URLs, customer names, or unannounced product detail; screenshots count (`.github/copilot-instructions.md:80`).
- Images: post images live in `src/assets/blog/<slug>/` and render through `<Screenshot>`; place each image where its topic is discussed; drop near-duplicates; never hand-author a hero prompt (`npm run hero` owns it).
- Publishing is the owner's call: leave `draft: true` until told otherwise, never flip `draft` or `featured`, set `updatedDate` when meaningfully revising a published post, link only to internal posts that exist, and do not open pull requests, merge, or trigger publish workflows unless asked (`.github/copilot-instructions.md:126`).
- Frontmatter shape (enforced by `src/content.config.ts`; observed counts): `title`, `description`, `pubDate`, `tags`, `draft`, `heroImage`, and `heroAlt` appear in all 33 posts; `featured` in 30; `updatedDate` in 24. The hero generator inserts `heroImage` and `heroAlt` directly after the `title:` line (`scripts/generate-hero.mjs:737-741`). The `draft` value is read by the publishing scripts through one shared helper (`scripts/lib/frontmatter.mjs`): it must be a YAML boolean (`true` or `false`; `True`, `TRUE`, `False`, and `FALSE` are accepted), a trailing comment is ignored, and anything else is treated as not publishable. The other fields (`title`, `description`, `tags`, hero fields) are still read with line-based regular expressions (`scripts/lib/posts.mjs`), so keep each on its usual `key: value` line.
- Post bodies in recent posts are hard-wrapped near 80 columns, with imports directly after the frontmatter `[TODO]` (only one post was sampled for wrapping).
- Heavy MDX component use: 194 `<Screenshot>`, 93 `<Explain>`, 31 `<Term>`, 6 `<Diagram>`, 6 `<Video>`, 4 `<Figure>`, 1 `<YouTubeEmbed>` across the 33 posts.

### Component and styling conventions

- Tailwind utility classes in markup, with design tokens defined once in an `@theme` block (`src/styles/global.css:10-46`); `class:list` is used for conditional classes (4 files); MDX-embeddable components add `not-prose` so article typography does not restyle them (7 components).
- Every interactive element needs an accessible name and a visible focus style; the post-build gate fails otherwise. The design system document (`DESIGN.md`) names the palette, type scale, and rules such as "flat at rest, shadows on interaction" and respects `prefers-reduced-motion` and `prefers-color-scheme`.
- Client scripts guard with `data-bound` and re-run on `astro:after-swap` (or `astro:page-load` for comments) because of Astro's `ClientRouter`.
- Because the CSP forbids inline style attributes, scripts never write `style=""` markup; effects are done with classes or CSS (for example the CSS scroll-timeline reading bar).

### Repository, commit, and line-ending conventions

- Commit and pull request titles are sentence-case imperative phrases, usually ending with the pull request number, for example "Add SAML vs OIDC FAQ to ServiceNow SSO post (#272)". Bot commits use `chore: auto-generate hero images for new posts [skip ci]`, `Publish posts scheduled for today`, and `Set <slug> to <state>` (`.github/workflows/generate-hero-images.yml`, `publish-scheduled.yml`, `publish-post.yml`). Bot-authored commits from these workflows appear throughout the history.
- Workflow shell steps receive user-controlled inputs through `env` entries (for example `INPUT_SLUG`), never by interpolating `${{ ... }}` into the script, and values are quoted (`.github/workflows/generate-hero-images.yml:93-103`). The workflows were checked with `actionlint` and `shellcheck` from outside the repository (see `TESTING.md`).
- The Git index stores LF (`git ls-files --eol` reports `i/lf`). This Windows checkout has `core.autocrlf=true`, so working files are CRLF (`w/crlf`). There is no `.gitattributes` or `.editorconfig`, and Prettier uses `endOfLine: "auto"`. The scripts that rewrite posts detect and preserve the file's line ending (`scripts/set-draft.mjs`, `scripts/lib/posts.mjs`).

### Known convention violations to clean up

None are open. Four items found on 2026-12-21 were fixed in pull request #275: a relative MDX body import, literal `\u2014` and `\u2192` escape sequences in the README, an empty `.env.example` section header for a tool the repository no longer uses, and a stale tag in the README frontmatter example. See `CONCERNS.md`, "Resolved since the original mapping".
