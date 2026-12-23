# Testing Patterns

> Mapped on 2026-12-21 against commit `8ca74df` (`main`) and updated on 2026-12-22 for the changes in pull request #275. Results below come from a real baseline run on 2026-12-21 (`npm ci`, `npm ci --prefix api`, `npm test`) and later full `npm test` runs on 2026-12-22, all on Windows with Node v26.15.1 and npm 11.21.3, plus the pull request's `Validate site` job (Ubuntu, Node 24), which passed `npm test` in 1 minute 27 seconds. Unknowns are marked `[TODO]`; intent-dependent items are marked `[ASK USER]`.

## Core Sections (Required)

### 1) Test Stack and Commands

- Primary test framework: Node's built-in test runner (`node --test`, `node:test`) with `node:assert/strict`. There is no Jest, Vitest, or browser-test dependency (`package.json`, `api/package.json`).
- Assertion/mocking tools: hand-written fakes and injected dependencies; real `Response` and `Headers` objects; `global.fetch` replaced and restored in API tests. No mocking library.
- Page-level checks: a custom post-build script, `scripts/check-site.mjs`, inspects every built HTML page (98 on this baseline) plus feeds, sitemap, search index, CSS, and selected source files.
- Commands:

```bash
npm ci && npm ci --prefix api          # install both lockfile roots first
npm test                               # full gate (what CI runs); package.json:21
npm run check:lockfiles                # lockfile provenance
npm run test:dev-routing               # 2 tests
npm run test:copilot-releases          # 14 tests (releases + lifecycle)
npm run test:notify                    # 7 tests
npm run test:content-scripts           # 6 tests (set-draft command line, shared draft parser, parseFrontmatter)
npm run test:csp                       # 7 tests (hash generation for the Content Security Policy)
npm --prefix api test                  # 19 tests (newsletter function)
npm run test:roadmap                   # 4 tests
npm run test:platform-verify           # 35 tests
npm run build                          # astro check (types) + astro build
npm run check:site                     # needs dist/ from a prior build
node --test scripts/notify-subscribers.test.mjs                       # one file
node --test --test-name-pattern="drafts by default" scripts/notify-subscribers.test.mjs   # one test by name
```

- Coverage: no coverage tool or threshold is configured, so there is no coverage number `[TODO]` `[ASK USER]`.
- Not run in the baseline: `npm run verify:platform` (it calls live public sources and takes about three minutes per the README) and any live Kit or Azure OpenAI call.

### 2) Test Layout

- Test file placement: beside the code under test. Script tests are `scripts/*.test.mjs`; the function's tests are `api/test/subscribe.test.js`. There is no shared `tests/` folder and no global setup file.
- Naming convention: `<subject>.test.mjs` (`notify-subscribers.test.mjs`, `copilot-platform-verify.test.mjs`); flat `test("sentence describing the behavior", ...)` calls, grouped in the largest file by comment banners (for example `// ---- links`). No `describe` blocks.
- Fixtures: `scripts/fixtures/copilot-lifecycle-sources.json` (observed content fingerprints) and `scripts/fixtures/copilot-preview-inventory.json` (every Preview-bearing field, with path and fingerprint). Several suites also read the real `public/copilot-agentic-platform/index.html` and the data modules, so they double as data-integrity tests.
- Setup and teardown: `api/test/subscribe.test.js` uses `beforeEach` to reset rate limits and Kit variables and `afterEach` to restore `fetch` and `process.env`.

### 3) Test Scope Matrix

| Scope                | Covered? | Typical target                                                                                                                                                                                                                     | Notes                                                                                                                                                                                                                                                          |
| -------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                 | Yes      | Newsletter handler; Kit notifier; publishing scripts (`set-draft.mjs`, the shared draft parser, `parseFrontmatter`); platform-verification libraries; chart data modules; hash generation for the Content Security Policy ("CSP"). | 94 tests across seven `test:*` scripts and the API suite.                                                                                                                                                                                                      |
| Integration          | Partial  | `verifyPlatform` end to end with stubbed network and GitHub runner; dev-routing imports `astro.config.mjs`; chart tests read the real HTML.                                                                                        | No test calls a live service.                                                                                                                                                                                                                                  |
| Post-build site gate | Yes      | Every built HTML page, `rss.xml`, `search.json`, sitemap, generated CSS, and the Content Security Policy ("CSP") in `dist/`.                                                                                                       | Enforces accessibility, SEO, link integrity, security headers, a hash-only `script-src` and `style-src` that covers every inline block, no inline style attributes, the search-size budget, and the `dist/` size and file-count budget (see `CONVENTIONS.md`). |
| End-to-end / browser | No       | User flows (search, newsletter submit, comments, theme toggle, mobile menu).                                                                                                                                                       | No Playwright or similar in the repository. The 2026-07-31 audit records manual browser validation. Client scripts are covered only by `check-site.mjs` source-regex assertions on `Term.astro` and `Header.astro`.                                            |
| Visual regression    | No       | n/a                                                                                                                                                                                                                                | None configured.                                                                                                                                                                                                                                               |
| Performance          | No       | n/a                                                                                                                                                                                                                                | The audit notes Lighthouse was not available; only the search-index size and the `dist/` size and file count are budgeted.                                                                                                                                     |

### 4) Mocking and Isolation Strategy

- Main mocking approach: dependency injection rather than module mocking. Functions accept `fetcher`, `fetchImpl`, `runner`, `git`, `kit`, `sleep`, `now`, and `log` parameters, and tests pass fakes (for example `fakeGit(files)` in `notify-subscribers.test.mjs`, a `respond()` helper that builds real `Response` objects in `copilot-platform-verify.test.mjs`).
- Isolation guarantees: API tests reset the in-memory rate limiter through the exported `resetRateLimitsForTests`, restore `fetch`, and restore `process.env` after every test. Time and waiting are injected, so tests do not sleep. `scripts/content-scripts.test.mjs` runs the real `scripts/set-draft.mjs` command line through `spawnSync` with the working directory set to a throwaway tree in the OS temp folder (the script reads and writes `src/content/blog` under the current directory), and removes the tree in `t.after`.
- Common failure modes:
  1. Snapshot pinning. Chart tests assert exact data (for example one roadmap record's GA month), so refreshing the data means updating assertions (`scripts/copilot-roadmap.test.mjs:70`; the README describes this).
  2. Nested runners hide failures. A `node --test` started from inside a test inherits `NODE_TEST_CONTEXT` and silently runs nothing while exiting 0, so `scripts/lib/platform-gate.mjs:20-23` deletes that variable before running the data tests.

### 5) Coverage and Quality Signals

- Coverage tool + threshold: none `[TODO]`.
- Current reported coverage: not available.
- Baseline results (2026-12-21, Windows, Node v26.15.1; `npm test` exit code 0):

| Step                              | Result                                                                                             |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run check:lockfiles`         | OK, 2 lockfiles checked                                                                            |
| `npm run test:dev-routing`        | 2 of 2 pass                                                                                        |
| `npm run test:copilot-releases`   | 14 of 14 pass                                                                                      |
| `npm run test:notify`             | 6 of 6 pass                                                                                        |
| `npm --prefix api test`           | 19 of 19 pass (the Functions library logs that it switched to test mode; this is expected)         |
| `npm run test:roadmap`            | 4 of 4 pass                                                                                        |
| `npm run test:platform-verify`    | 35 of 35 pass                                                                                      |
| `astro check`                     | 79 files, 0 errors, 0 warnings, 2 hints (`scripts/copilot-platform-verify.test.mjs:90` and `:761`) |
| `astro build`                     | 97 pages built in about 1 minute                                                                   |
| `npm run check:site`              | Passed for 98 HTML pages (the 97 built pages plus the copied chart page)                           |
| `prettier --check` (format paths) | All matched files use Prettier code style                                                          |

Total test cases: 80 on 2026-12-21. After the fixes, a second full `npm test` run on 2026-12-22 (same machine, exit code 0, 58 seconds) passed 87 tests (dev-routing 2, copilot-releases 14, notify 7, content-scripts 6, API 19, roadmap 4, platform-verify 35), type-checked 81 files with 0 errors, 0 warnings, and the same 2 hints, built 97 pages in 14.5 seconds, and passed `check:site` for 98 HTML pages. Later runs the same day, after the size budget and the post edits, passed the same suite and `check:site` (for example, "dist is 105.1 MB of 200 MB and 1516 of 12000 files"). After the dependency refresh, the CI gate on `main` printed "dist is 67.6 MB of 200 MB and 1314 of 12000 files" with the same 87 tests and 97 pages. The 2026-12-21 run took about three minutes after dependencies were installed on this machine; `npm ci` itself took about seven minutes for the root install.

- Known gaps (no test imports or runs these):
  - `scripts/generate-hero.mjs`, `scripts/generate-figures.mjs`, `scripts/lib/azure-openai.mjs`, and every export of `scripts/lib/posts.mjs` except `parseFrontmatter`.
  - `scripts/setup-azure-swa.sh` and the workflow YAML itself: no `actionlint` or `shellcheck` configuration is checked in. All eight workflows were linted once with `actionlint` (using `shellcheck`) from outside the repository on 2026-12-22 and passed, and the inline shell of `generate-hero-images.yml` was executed under `bash -e` against the original workflow's results; no test in the repository covers either.
  - The CLI entry points `scripts/verify-copilot-platform.mjs`, `scripts/publish-platform-report.mjs`, and `scripts/copilot-releases-report.mjs` (the libraries they call are tested; the entry-point assembly is not).
  - The rules inside `scripts/check-site.mjs` and `scripts/check-lockfiles.mjs`. They are gates, but a regression in a rule would not be caught.
- Covered since 2026-12-22 (`scripts/content-scripts.test.mjs` and one notifier test): `scripts/set-draft.mjs` through its command line (list, single post, and `--publish-due`), the shared `draft` parser, `parseFrontmatter`, and the notifier's handling of a trailing comment on `draft:`. These tests fail against the original scripts (see `CONCERNS.md`).
- Flaky or environment-sensitive areas: none observed in the baseline run or in the pull request's CI run on Ubuntu with Node 24 `[TODO]` (one run each is thin evidence). The two largest time costs are `npm ci` and the Astro build.

### 6) Evidence

- `package.json:17-27` (test and check scripts), `api/package.json:13`
- `scripts/dev-routing.test.mjs`, `scripts/copilot-roadmap.test.mjs`, `scripts/notify-subscribers.test.mjs`, `scripts/content-scripts.test.mjs`, `scripts/copilot-platform-verify.test.mjs`, `scripts/copilot-releases.test.mjs`, `scripts/copilot-lifecycle.test.mjs`
- `api/test/subscribe.test.js`
- `scripts/check-site.mjs`, `scripts/check-lockfiles.mjs`, `scripts/lib/platform-gate.mjs`
- `scripts/fixtures/copilot-lifecycle-sources.json`, `scripts/fixtures/copilot-preview-inventory.json`
- `.github/workflows/azure-static-web-apps.yml` (the `validate` job runs `npm test`), `.github/workflows/publish-scheduled.yml`, `.github/workflows/publish-post.yml`
- Terminal output: the 2026-12-21 baseline run, the 2026-12-22 runs after the fixes, `prettier --check`, `actionlint` with `shellcheck`, and the `Validate site` job of the pull request's Actions run

## Extended Sections (Optional)

### What CI runs

| Workflow                                                                                             | Test and check steps                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `azure-static-web-apps.yml` (`validate`, every push and pull request to `main`, and each manual run) | `npm ci`, `npm ci --prefix api`, `node --check api/src/functions/subscribe.js`, `npm test`                                                                    |
| `publish-scheduled.yml` and `publish-post.yml`                                                       | The same sequence before the commit lands, so a publish is gated by the full suite.                                                                           |
| `verify-copilot-platform.yml` (weekly)                                                               | `scripts/verify-copilot-platform.mjs`, which runs the data tests (`test:copilot-releases`, `test:roadmap`) inside the patch gate; it does not run `npm test`. |
| `generate-hero-images.yml`, `generate-post-figures.yml`                                              | No tests; generated files are committed with `[skip ci]`.                                                                                                     |

Pull requests from forks and Dependabot run `validate` but not the deploy job (`.github/workflows/azure-static-web-apps.yml:52-63`).

### Test-writing recipes used here

- New pure logic in `scripts/`: export the function, accept its I/O as parameters, and test it with a fake in a sibling `*.test.mjs`.
- New function branches: add a `test(...)` to `api/test/subscribe.test.js` using the `request({ body, headers })` builder and `enableKit()`.
- New site rule: add a check to `scripts/check-site.mjs` that calls `fail(...)`; keep the message prefixed with the route so the failing page is obvious.
- Command-line scripts that read the current directory: run the real script with `spawnSync` and a throwaway working directory, as `blogTree()` does in `scripts/content-scripts.test.mjs`.
