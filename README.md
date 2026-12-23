# russrimmerman.com

The personal blog and portfolio of **Russ Rimmerman**, Microsoft Cloud Solution
Architect. Built with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com),
deployed to [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/).
The deployable Static Web Apps configuration lives in
[`public/staticwebapp.config.json`](public/staticwebapp.config.json) so Astro
copies it into `dist/` for prebuilt deployments.

## Features

- ⚡ Astro static site — near-zero JavaScript, fast and SEO-friendly
- ✍️ Blog authored in Markdown/MDX via Astro Content Collections
- 🗂️ Projects/portfolio showcase
- 🏷️ Tags & topic pages
- 🌗 Dark/light mode with no-flash theme loading
- 💬 Giscus comments on blog posts (GitHub Discussions)
- 📰 RSS feed, sitemap, canonical URLs, Open Graph cards, and JSON-LD
- 📧 Newsletter signup with server-side provider configuration and availability checks
- ♿ Skip links, keyboard navigation, reduced-motion support, and responsive images
- 🔒 Privacy disclosure, opt-in comment loading, CSP, and security headers
- 🖼️ AI-generated, topic-aware photorealistic enterprise post hero images (Entra ID / OIDC — no API key)
- 📐 AI-generated explanatory in-article figures, added only where a diagram genuinely helps
- 🎨 Azure-inspired design system

## Prerequisites

- **Node.js** ≥ 24 (matches the version used in CI — see `.github/workflows/*.yml`).
- **npm** ≥ 10 (bundled with Node 24).

Verify your local versions:

```bash
node --version   # v24.x or newer
npm --version    # 10.x or newer
```

If you need to switch Node versions, [`nvm`](https://github.com/nvm-sh/nvm),
[`fnm`](https://github.com/Schniz/fnm), or [Volta](https://volta.sh/) all work.

## Getting started

```bash
npm install
npm run dev      # start the dev server at http://localhost:4321
```

## Scripts

| Command                   | Description                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`             | Start the local dev server on `http://localhost:4321` (host-exposed).                                                                                                                             |
| `npm run start`           | Alias for `npm run dev` — same host-exposed dev server.                                                                                                                                           |
| `npm run build`           | Type-check with `astro check`, build the production site to `dist/`, then hash its inline scripts and styles into the Content Security Policy.                                                    |
| `npm run check:site`      | Check generated metadata, structured data, headings, links, images, sitemap exclusions, required files, and that `dist/` stays under the Static Web Apps Free plan budget (200 MB, 12,000 files). |
| `npm run check:lockfiles` | Verify npm registry provenance for every lockfile (also part of `npm test`).                                                                                                                      |
| `npm test`                | Full gate: lockfile check, all `node --test` suites (API included), build with type checking, and `check:site`.                                                                                   |
| `npm run test:<suite>`    | Run one `node --test` suite: `dev-routing`, `copilot-releases`, `notify`, `content-scripts`, `csp`, `roadmap`, or `platform-verify`.                                                              |
| `npm run preview`         | Preview the production build locally.                                                                                                                                                             |
| `npm run astro`           | Passthrough to the Astro CLI (`npm run astro -- <cmd>`).                                                                                                                                          |
| `npm run hero`            | Generate topic-aware AI hero images for posts (see [Auto-generating blog hero images](#auto-generating-blog-hero-images)).                                                                        |
| `npm run figures`         | Generate explanatory in-article figures for posts (see [Auto-generating in-article figures](#auto-generating-in-article-figures)).                                                                |
| `npm run verify:platform` | Run the weekly Copilot platform chart verification locally (see [Run it manually](#run-it-manually)).                                                                                             |
| `npm run format`          | Format the maintained source and configuration paths listed in `package.json`; editorial content and skill files outside those paths are intentionally excluded.                                  |

### Content Security Policy and inline code

`public/staticwebapp.config.json` keeps `'unsafe-inline'` in `script-src` and `style-src` as its source default. `npm run build` ends with `scripts/apply-csp-hashes.mjs`, which replaces it in `dist/staticwebapp.config.json` with SHA-256 hashes of every inline `<script>` and `<style>` in the built pages, including the standalone chart page. Only inline code the build emitted can run, and an injected inline script or style is blocked.

You don't configure anything when you add an inline script: the next build hashes it. `npm run check:site` fails if `'unsafe-inline'` is left in either directive or if any inline block on any page isn't covered. Run `npm run build` (not just `astro build`) before you deploy `dist/` by hand.

## Copilot platform chart roadmap evidence

The standalone `/copilot-agentic-platform/` chart lives in
`public/copilot-agentic-platform/index.html`. Its reviewed roadmap snapshot is
`public/copilot-agentic-platform/roadmap.js`, sourced from the official
[Microsoft 365 Roadmap feed](https://www.microsoft.com/releasecommunications/api/v2/m365/rss).
During `npm run dev`, a development-only Vite middleware serves that index for
both `/copilot-agentic-platform` and `/copilot-agentic-platform/`, matching Azure
Static Web Apps directory-index serving. The canonical link remains
`/copilot-agentic-platform/`; the production build and hosting configuration are
unchanged.
Each matched feature shows record IDs, cloud/platform scope, record-update and
verification dates, separate Preview/GA target months, and the reported rollout
status. These are reviewed static data, not a live feed.

Use the roadmap for release timing and Microsoft Learn for implementation
guidance. Do not infer launch from an elapsed target month or apply a narrow
enhancement's date to an entire product. `statusRecord` identifies records that
support a whole-entry lifecycle correction; other records are feature-scoped
context, with discrepancies called out in the chart. Unmatched entries retain
their catalog labels and are not represented as roadmap-verified.

Run `npm run test:roadmap` after updating this snapshot. It also runs in
`npm test`. Format the snapshot and test with
`npx prettier --write public/copilot-agentic-platform/roadmap.js scripts/copilot-roadmap.test.mjs`.

## Writing a blog post

Create a Markdown file in `src/content/blog/`:

```md
---
title: "My Post Title"
description: "A short summary used for cards, SEO, and RSS."
pubDate: 2026-07-08
tags:
  [
    "Azure",
    "AI",
    "Microsoft Foundry",
    "Agents",
    "MCP",
    "Copilot",
    "Copilot Studio",
    "Microsoft Graph",
    "Intune",
    "Power Platform",
    "Identity",
    "Security",
    "Vibe Coding",
    "Tools",
    "Design",
    "Microsoft",
    "Getting Started",
    "Projects",
  ]
featured: false # set true to surface on the home page
draft: false # set true to hide from the site
---

Your content here…
```

A post can carry its own `heroImage` (used on cards and the article header). You
can supply one yourself, or **auto-generate a topic-aware photorealistic
enterprise image** — see [Auto-generating blog hero images](#auto-generating-blog-hero-images).
When you set `heroImage`, the content schema also requires a concise `heroAlt`
description of what the image communicates.
Posts without an image fall back to a branded placeholder, so nothing looks
broken in the meantime.

Add a project by creating a Markdown file in `src/content/projects/`.

## Configuration

Site-wide values live in [`src/consts.ts`](src/consts.ts): title, tagline,
social links, and **Giscus** settings.

### Enabling Giscus comments

1. Push this repo to GitHub as a **public** repository.
2. Enable **Discussions** on the repo (Settings → General → Features).
3. Install the [giscus GitHub App](https://github.com/apps/giscus) on the repo.
4. Visit [giscus.app](https://giscus.app), enter your repo, and copy the
   generated `repo`, `repoId`, `category`, and `categoryId` values.
5. Paste them into the `GISCUS` object in `src/consts.ts`.

Until configured, blog posts show a friendly placeholder instead of comments.

### Newsletter

The signup form (`src/components/NewsletterSignup.astro`) posts to an Azure
Static Web Apps **managed API function** at `/api/subscribe`
(`api/src/functions/subscribe.js`), which forwards the address to your provider.
The provider API key stays server-side and is never exposed to the browser.

Configure Kit by adding these values in the Static Web App under
**Settings → Environment variables** (Application settings):

**Kit**

| Name              | Value                                                    |
| ----------------- | -------------------------------------------------------- |
| `KIT_API_KEY`     | your Kit API v4 key (required)                           |
| `KIT_FORM_ID`     | numeric Kit form ID (recommended; enables double opt-in) |
| `KIT_TAG_ID`      | optional numeric Kit tag ID                              |
| `ALLOWED_ORIGINS` | every origin the site is served from, comma-separated    |

`ALLOWED_ORIGINS` is required, not optional. Static Web Apps proxies `/api/*` to
a managed Functions host and does not pass the public hostname through, so the
function cannot work out which origin the browser actually used. Without this
setting every browser submission is rejected as cross-origin and the form shows
a generic error. Include the `*.azurestaticapps.net` default hostname alongside
the custom domain, for example:

```
https://www.russrimmerman.com,https://russrimmerman.com,https://<name>.azurestaticapps.net
```

Until the provider is configured the endpoint returns a friendly "not available
yet" message rather than silently discarding the signup. The form validates the
email, includes a honeypot for bots, shows accessible loading/success/error
states, and only reports success when the provider confirms it.

To test the function locally, run the SWA CLI (`swa start dist --api-location
api`) after `npm run build`; the plain `astro dev` server does not serve `/api`.

#### Emailing subscribers when a post goes live

After a post goes live, the `Notify subscribers` workflow
(`.github/workflows/notify-subscribers.yml`, backed by
`scripts/notify-subscribers.mjs`) creates a Kit broadcast containing the post
title, description, and a link. It runs once the site deploy finishes, after the
daily scheduled publish, the manual **Publish or unpublish a post** workflow, or
a push to `main` that flips a post from draft to live.

It only acts on posts whose `draft` value changed from `true` (or missing) to
live, skips any post that already has a Kit broadcast (matched on the
description `Blog post: <slug>`), and refuses to run if more than three posts
went live at once.

Setup in **Settings → Secrets and variables → Actions**:

| Kind     | Name                     | Value                                                                  |
| -------- | ------------------------ | ---------------------------------------------------------------------- |
| Secret   | `KIT_API_KEY`            | Kit API v4 key (required; without it the job warns and exits)          |
| Variable | `KIT_NOTIFY_MODE`        | `draft` (default) creates an unsent draft; `send` schedules the email  |
| Variable | `KIT_SEND_DELAY_MINUTES` | optional, `send` mode only, 5-1440, default 15 (time to cancel in Kit) |
| Variable | `KIT_EMAIL_TEMPLATE_ID`  | optional numeric Kit email template ID                                 |
| Variable | `SITE_URL`               | optional, defaults to `https://www.russrimmerman.com`                  |

To roll it out safely, run **Notify subscribers** from the Actions tab with a
post slug and `dry-run`, then `draft`, and review the draft in Kit. Once it
looks right, set `KIT_NOTIFY_MODE` to `send`. In `send` mode the workflow waits
for the post URL to respond before scheduling, so the email never links to a
page that is not live yet.

## Auto-generating blog hero images

Each blog post can have a `heroImage`. Instead of designing one by hand, the
`npm run hero` generator produces a topic-aware, photorealistic **"Portal 360"
enterprise hero image**: it reads the post's title, summary, and tags, maps them
to a cinematic enterprise scene (e.g. Copilot Studio → an intelligent business
operations center orchestrating AI agents; Identity → a secure identity gateway
verifying tokens), sends the prompt to **Azure OpenAI (`gpt-image-1`)**, optimizes
the result to a WebP in `src/assets/blog/`, and writes the `heroImage` +
`heroAlt` frontmatter for you. Images are pure text-to-image — no headshot,
logos, or on-image text.

> **Why this is more secure:** authentication is **Microsoft Entra ID (OIDC)**,
> not an API key. `DefaultAzureCredential` obtains a **short-lived, RBAC-scoped
> access token** (`az login` locally; federated OIDC in CI). There is no
> long-lived key to commit, leak, or rotate, and access is governed by a role
> assignment you can revoke at any time. It also works in tenants where
> key-based auth is disabled.

This is deliberately a **local / CI generator, never a page-build step** — image
generation costs money per call and is non-deterministic. Generate once, commit
the static WebP, and every site build just serves the file.

### One-time setup

1. **Configure the endpoint + deployment** (non-secret). Locally, add them to
   `.env` (already gitignored):

   ```bash
   AZURE_OPENAI_ENDPOINT=https://<resource>.openai.azure.com
   AZURE_OPENAI_IMAGE_DEPLOYMENT=<your-gpt-image-1-deployment-name>
   ```

2. **Grant access.** Assign the identity you sign in as the **`Cognitive
Services OpenAI User`** role on the Azure OpenAI resource. No key required.
3. **Sign in:** `az login` (device code in headless environments:
   `az login --use-device-code`).

### Generating images

```bash
npm run hero -- <post-slug>          # one post, e.g. vibe-coding-lessons
npm run hero -- <post-slug> --dry-run  # preview the prompt only (no token/API call)
npm run hero -- <post-slug> --force  # overwrite an existing image
npm run hero -- --missing            # every published post that lacks an image
npm run hero -- --missing --include-drafts   # ...including drafts
npm run hero -- --list-missing       # just list posts without an image
```

Review the generated WebP, then commit it alongside the post. To change a
post's scene, edit the `TOPIC_SCENES` map in
[`scripts/generate-hero.mjs`](scripts/generate-hero.mjs) or reorder the post's
tags (the most specific matching topic wins).

### Fully automated (GitHub Actions)

The workflow at
[`.github/workflows/generate-hero-images.yml`](.github/workflows/generate-hero-images.yml)
runs whenever a post is pushed to `main` without a `heroImage` (or on demand via
**Run workflow**). It logs in with the **same Entra ID / OIDC federated identity
as the deploy workflow** — no secrets — generates the missing images, and commits
them back.

To enable it:

1. Reuse the deploy identity (see [Deploying to Azure Static Web Apps](#deploying-to-azure-static-web-apps))
   and additionally grant it the **`Cognitive Services OpenAI User`** role on the
   Azure OpenAI resource:

   ```bash
   OPENAI_ID=$(az cognitiveservices account show --name "<openai-resource>" --resource-group "<rg>" --query id -o tsv)
   APP_ID=$(az ad app list --display-name "russrimmerman-blog-deploy" --query "[0].appId" -o tsv)
   az role assignment create --assignee "$APP_ID" --role "Cognitive Services OpenAI User" --scope "$OPENAI_ID"
   ```

2. Add the repo **Variables** (not secrets — an endpoint and a deployment name
   are not sensitive) under **Settings → Secrets and variables → Actions →
   Variables**: `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_IMAGE_DEPLOYMENT`, and
   `AZURE_OPENAI_CHAT_DEPLOYMENT`. The identity secrets (`AZURE_CLIENT_ID`,
   `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`) are shared with the deploy
   workflow.

   Both generator workflows read `AZURE_OPENAI_CHAT_DEPLOYMENT` as
   `${{ vars.AZURE_OPENAI_CHAT_DEPLOYMENT || secrets.AZURE_OPENAI_CHAT_DEPLOYMENT }}`,
   so an older repo _secret_ of that name still works. The variable wins when
   both exist. It is optional for hero images (without it they fall back to the
   static topic map) and required for figures.

> The auto-commit is made with the built-in `GITHUB_TOKEN`, which by design does
> **not** re-trigger other workflows — so the deploy workflow won't run on that
> commit. To publish the new images, run **Azure Static Web Apps CI/CD** from the
> Actions tab (**Run workflow** on `main`), or push any follow-up change.

## Auto-generating in-article figures

A hero image sets the tone; it does not explain anything. Some posts also need a
diagram in the middle of the article (a trust chain, an architecture topology, a
permission boundary, an ordered sequence) so a reader at any experience level can
follow along without reverse-engineering it from prose.

`npm run figures` handles that. It reads a post **section by section**, asks the
chat deployment which sections genuinely need a picture, generates a labeled
concept diagram for each one, writes the WebP to
`src/assets/blog/<slug>/figure-<name>.webp`, and inserts the
[`<Figure>`](src/components/Figure.astro) markup (with `alt` text and a caption)
into the post's MDX right after that section's opening paragraph.

It uses the **same Azure OpenAI endpoint, deployments, and Entra ID auth as the
hero generator**, so [One-time setup](#one-time-setup) covers it. The one extra
requirement is `AZURE_OPENAI_CHAT_DEPLOYMENT`, which is optional for hero images
but **required** here: the chat model is what decides whether a section warrants
a figure at all.

The bar for adding a figure is deliberately high. Sections that already contain
an image are skipped, and "this post needs no diagrams" is a normal, expected
result. The generator does not pad a post with decoration.

### Generating figures

```bash
npm run figures -- <post-slug>              # analyze one post and generate its figures
npm run figures -- <post-slug> --dry-run    # print the plan + prompts, generate nothing
npm run figures -- <post-slug> --max 2      # cap figures for this post (default 3)
npm run figures -- <post-slug> --force      # regenerate figures that already exist
npm run figures -- --all                    # every published post
npm run figures -- --all --include-drafts   # ...including drafts
```

Start with `--dry-run`: it prints which sections were chosen, the alt text, and
the full image prompt without spending a single image call. Review the generated
WebP files and the inserted markup, then commit both with the post. To drop a
figure, delete its `<Figure>` block, its `import`, and the WebP.

### On demand (GitHub Actions)

The workflow at
[`.github/workflows/generate-post-figures.yml`](.github/workflows/generate-post-figures.yml)
runs the same generator from **Run workflow**. It is deliberately
`workflow_dispatch` only: unlike hero images, adding figures rewrites the body of
a post, so it should always be an explicit, reviewed action. It needs the same
configuration as the hero workflow, with `AZURE_OPENAI_CHAT_DEPLOYMENT` being
required rather than optional.

## Deploying to Azure Static Web Apps

A GitHub Actions workflow is included at
[`.github/workflows/azure-static-web-apps.yml`](.github/workflows/azure-static-web-apps.yml).
It signs in to Azure with **Microsoft Entra ID via OIDC** (federated
credentials) — so **no long-lived secret is ever stored in GitHub**. It then
uses that short-lived, least-privilege sign-in to read the Static Web App's
deployment token **at runtime** and publish. Nothing sensitive is committed,
stored as a repo secret, or left to rotate.

### The easy way — one command

Sign in to Azure and GitHub, then run the provisioning script. It's idempotent
(safe to re-run) and creates **everything**: the resource group, the Static Web
App, the deployment identity, its federated credentials, a custom
least-privilege role, and all the GitHub configuration.

```bash
az login        # or: az login --use-device-code   (headless containers)
gh auth login   # needs the `repo` scope + repo admin

./scripts/setup-azure-swa.sh
```

Override any default with an environment variable:

```bash
SWA_NAME=my-blog RESOURCE_GROUP=my-blog-rg LOCATION=westeurope \
  ./scripts/setup-azure-swa.sh
```

Then push to `main` — the workflow builds and deploys automatically. That's it.

> Forked-PR preview environments still won't deploy: pull requests from forks
> can't obtain an OIDC token. Pushes to `main` and PRs from branches in this repo
> work.

### What the script sets up (and why)

| #   | Resource                                   | Why it exists                                                                                                                                     |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Resource group                             | A container so every resource is managed and deleted together.                                                                                    |
| 2   | Static Web App (Free)                      | Hosts the built site and the `/api` functions.                                                                                                    |
| 3   | Entra app registration + service principal | The identity GitHub Actions "becomes" — scoped, auditable, revocable.                                                                             |
| 4   | Two federated credentials                  | Let GitHub prove its identity to Azure with a short-lived OIDC token instead of a secret. One trusts the `main` branch, one trusts pull requests. |
| 5   | Custom least-privilege role                | Grants the identity exactly one permission — read this one SWA's deployment token — and nothing else.                                             |
| 6   | 3 secrets + 2 variables                    | Non-sensitive identifiers telling the workflow which identity to use and which SWA to deploy to.                                                  |

#### One-time identity setup — let your coding agent do it

You don't have to run these commands by hand. Paste the prompt below into your
coding agent (GitHub Copilot, etc.) and let it execute the CLI for you. First do
the two things an agent **cannot** do for you (see
[What the agent can't do](#what-the-agent-cant-do-and-how-to-unblock-it) below):
sign in to Azure and GitHub. Once you're signed in, the agent can run everything
else.

> **Prompt to give your agent:**
>
> "Set up OIDC deployment for this repo's Azure Static Web App. I've already run
> `az login` and `gh auth login`. Run `./scripts/setup-azure-swa.sh` (ask me for
> the Static Web App name, resource group, and region first if they aren't the
> defaults). Show me each command before you run it and stop if any command
> fails."

If you'd rather run the steps by hand instead of the script, these are the exact
commands it runs:

```bash
APP_NAME="russrimmerman-blog-deploy"
RESOURCE_GROUP="<your-resource-group>"
SWA_NAME="<your-static-web-app-name>"
REPO="russrimm/Russ-Rimmerman-Blog"

# 1. Create the app registration + service principal (the CI/CD identity)
az ad app create --display-name "$APP_NAME"
APP_ID=$(az ad app list --display-name "$APP_NAME" --query "[0].appId" -o tsv)
az ad sp create --id "$APP_ID"

# 2. Federated credentials — one for the main branch, one for pull requests.
#    This is how GitHub proves its identity to Azure with no stored secret.
az ad app federated-credential create --id "$APP_ID" --parameters '{
  "name": "github-main-branch",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:russrimm/Russ-Rimmerman-Blog:ref:refs/heads/main",
  "audiences": ["api://AzureADTokenExchange"]
}'
az ad app federated-credential create --id "$APP_ID" --parameters '{
  "name": "github-pull-requests",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:russrimm/Russ-Rimmerman-Blog:pull_request",
  "audiences": ["api://AzureADTokenExchange"]
}'

# 3. Custom least-privilege role — the identity can ONLY read this one SWA's
#    deployment token, nothing else. The workflow reads that token at runtime.
SWA_ID=$(az staticwebapp show --name "$SWA_NAME" --resource-group "$RESOURCE_GROUP" --query id -o tsv)
az role definition create --role-definition "{
  \"Name\": \"SWA Deployment Token Reader ($SWA_NAME)\",
  \"IsCustom\": true,
  \"Description\": \"Read one Static Web App's deployment token for CI/CD.\",
  \"Actions\": [\"Microsoft.Web/staticSites/read\", \"Microsoft.Web/staticSites/listSecrets/action\"],
  \"AssignableScopes\": [\"$SWA_ID\"]
}"
az role assignment create --assignee "$APP_ID" --role "SWA Deployment Token Reader ($SWA_NAME)" --scope "$SWA_ID"

# 4. Store identifiers (not access keys) as GitHub Actions secrets + variables
gh secret set AZURE_CLIENT_ID       --repo "$REPO" --body "$APP_ID"
gh secret set AZURE_TENANT_ID       --repo "$REPO" --body "$(az account show --query tenantId -o tsv)"
gh secret set AZURE_SUBSCRIPTION_ID --repo "$REPO" --body "$(az account show --query id -o tsv)"
gh variable set SWA_NAME            --repo "$REPO" --body "$SWA_NAME"
gh variable set SWA_RESOURCE_GROUP  --repo "$REPO" --body "$RESOURCE_GROUP"
```

If the old `AZURE_STATIC_WEB_APPS_API_TOKEN` secret still exists, delete it
(`gh secret delete AZURE_STATIC_WEB_APPS_API_TOKEN`) — the workflow no longer
uses it, and an unused secret is needless attack surface.

##### What the agent can't do (and how to unblock it)

A few steps need a human because they're interactive or depend on your account's
privileges. Handle these and the agent can run the rest unattended.

- **Signing in to Azure and GitHub.** `az login` and `gh auth login` open a
  browser (or ask you to paste a device code) — an agent can't complete that
  handshake. **Unblock it:** run them yourself first. In a headless container,
  use `az login --use-device-code` and `gh auth login` and complete the browser
  step. After that, the CLIs stay authenticated for the agent's session.
- **Creating the app registration.** `az ad app create` needs a directory role
  that can register applications — **Application Developer** (or higher, e.g.
  **Application Administrator**), or a tenant that hasn't restricted app
  registration to admins. **If it fails** with an authorization error, either ask
  a Global/Application Administrator to grant you the role (or to run step 1 and
  hand you the resulting `appId`), then let the agent continue from step 2.
- **Creating and assigning the custom role.** `az role definition create` and
  `az role assignment create` both require **Owner** or **User Access
  Administrator** on the Static Web App (or its resource group / subscription).
  **If either fails** with `AuthorizationFailed`, ask an owner of that scope to
  run step 3 with your `APP_ID`, then let the agent finish step 4.
- **Setting GitHub secrets.** `gh secret set` needs **admin** on the repo and a
  `gh` session with the `repo` scope. **If it fails**, run
  `gh auth refresh -h github.com -s repo` (or add the secrets manually under
  **Settings → Secrets and variables → Actions**), then re-run step 4.

Tell your agent to **show each command before running it and stop on the first
failure** — that way an authorization error surfaces immediately with the exact
step to hand off, instead of leaving a half-configured identity.

#### Troubleshooting the deploy

**`azure/login@v2` fails with "Not all values are present. Ensure 'client-id' and
'tenant-id' are supplied."**

The login step received empty `client-id`/`tenant-id` values, which means one or
more of the `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` repo
secrets is **missing or empty**. Fix it:

1. Confirm which secrets exist — repo **Settings → Secrets and variables →
   Actions**, or run `gh secret list`. You need all three.
2. If the Entra identity already exists, just (re)set the secrets — you don't need
   to recreate the app registration:

   ```bash
   APP_ID=$(az ad app list --display-name "russrimmerman-blog-deploy" --query "[0].appId" -o tsv)
   gh secret set AZURE_CLIENT_ID --body "$APP_ID"
   gh secret set AZURE_TENANT_ID --body "$(az account show --query tenantId -o tsv)"
   gh secret set AZURE_SUBSCRIPTION_ID --body "$(az account show --query id -o tsv)"
   ```

   If the app registration doesn't exist yet, run the full
   [one-time identity setup](#one-time-identity-setup--let-your-coding-agent-do-it)
   above first.

3. If `gh secret set` fails with a permission error, run
   `gh auth refresh -h github.com -s repo` (needs repo admin) or add the secrets
   manually in the Actions secrets UI, then re-run.
4. Re-run the failed run from **Actions → Re-run jobs**, or push a new commit to
   `main`.

> Pull requests from **forks** can't obtain an OIDC token, so this step will
> always fail for them by design. Only pushes to `main` and PRs from branches in
> this repo can deploy.

### When the size budget trips

`npm run check:site` fails the build when `dist/` passes 200 MB or 12,000 files.
The Free plan allows 250 MB and 15,000 files per app, so the check is an early
warning, not the limit. If it fails, work through these in order:

1. Find what grew. Compare `dist/_astro` with the last good build. Images are
   most of the weight.
2. Trim image variants: drop screenshots that overlap and keep one clear image
   per point.
3. Move large video off the site and embed it from external hosting.
4. Move the app to the Standard plan, which raises the app size limit to 500 MB.
   Do this last, because Standard is a paid plan.

Raise the budget in `scripts/check-site.mjs` only after one of these, and keep it
below the plan limit.

### Custom domain (www.russrimmerman.com)

In the Static Web App → **Custom domains**, add `www.russrimmerman.com` and
create the `CNAME` record your DNS provider requires. For the apex
(`russrimmerman.com`), add it as well and set up the apex/ALIAS record or a
redirect to `www`. SSL certificates are provisioned automatically.

## Copilot platform release evidence

The standalone `/copilot-agentic-platform/` chart keeps its original catalog
snapshot in `public/copilot-agentic-platform/index.html`. The adjacent
`releases.js` contains a separate, dated official-source review. Verified records
update the chart's lifecycle labels **before** indexing, counts, filters, and
detail panels are built. `preview-audit.js` records the full Preview inventory's
scoped decisions. Mixed or unresolved Preview badges display **Status not stated**,
not inferred GA; their feature-specific Preview caveats and original snapshot
remain available. Unreviewed entries retain their original labels.

When maintaining this snapshot:

- Match the exact product, feature, harness, platform, and cloud. A GA parent
  product can include preview features. A release-note directory or a link to a
  product's updates is not lifecycle confirmation for its children.
- Keep announcement dates separate from checked dates. Preserve `YYYY-MM`
  precision where the source only names a month. Roadmap target dates are
  forecasts, not evidence that a release launched.
- Add official changelog/release-note sources by exact family or product ID.
  Document stale histories and documentation-only updates in the source scope.
  Do not broaden the HTTPS exact-host allowlist to arbitrary domains.
- Keep the app's selected recent announcements dated and linked. Do not mix
  IDE-only or CLI-only changes into desktop-app release notes, or relabel preview
  integrations as whole-app preview.
- Run `npm run test:copilot-releases` and `npm run build`. Check the production
  page at desktop and narrow widths, in light and dark mode.
- Generate a per-entry coverage artifact outside the repository with
  `node scripts/copilot-releases-report.mjs > <session-artifact-path>`.
  This enumerates every catalog entry and Preview-bearing catalog, enrichment,
  correction, review, and roadmap field, with stable paths, text fingerprints,
  sources, dates, and dispositions. Coverage is not confirmation: the report
  separately lists unresolved products, stale evidence, contradictions, and
  unmatched IDs. Never claim exhaustive availability verification while any
  lifecycle remains unresolved.
- Run `node scripts/copilot-releases-report.mjs --refresh > <session-artifact-path>`
  for opt-in official-document and exact-roadmap API observations. This does not
  change labels or checked dates. It rejects HTTP/redirect/body/schema failures,
  unknown statuses, mismatched IDs, and inconsistent milestones. It reports
  changed source bodies and full roadmap scope (clouds, platforms, descriptions,
  dates) for adjudication. Nonzero exit means failed, unreviewed, changed, stale,
  contradictory, or unmatched evidence; unresolved decisions remain explicit in
  every report even when no new drift is detected.
- Review changed evidence manually against the exact feature before updating a
  decision or its per-record `checked` date. Preserve publication, source-updated,
  and verification dates separately. A successful fetch does not reverify a
  lifecycle; an elapsed target month never promotes a record to GA.
- `scripts/fixtures/copilot-preview-inventory.json` locks every Preview field's
  path and fingerprint. Regenerate with `--inventory` only after reviewing each
  added or changed designation. `copilot-lifecycle-sources.json` stores observed
  content fingerprints for drift detection, not availability approvals. Update
  individual fingerprints only after inspecting the corresponding refresh row;
  failed sources have no approved fingerprint and keep failing explicitly.
  Deterministic fixtures and tests run in CI; live refresh is never part of a build.

The release review and the Microsoft 365 roadmap snapshot coexist
as separate evidence sections. Retain both modules and test commands when
updating either review. The desktop-app GA record confirms the same June 17,
2026 announcement, not a second launch. This module does not infer or overwrite
lifecycle changes for unmatched roadmap entries.

## Weekly accuracy check of the Copilot platform chart

The `Verify Copilot platform chart` workflow
(`.github/workflows/verify-copilot-platform.yml`) re-checks
`/copilot-agentic-platform/` against official sources every **Monday at 12:17
UTC** (07:17 CDT / 06:17 CST). It also runs on demand from **Actions > Verify
Copilot platform chart > Run workflow**. It reports and proposes; it never
merges, never pushes to `main`, and never changes anything it could not verify.

**No automation can guarantee that the page is 100% accurate.** The report is
built to show where that is not yet proven: any chart entry without an exact
official lifecycle source is listed as **Unverified**, not passed.

### What it checks

| Check                        | How                                                                                                                                                                                                                                                  | Result                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Chart lifecycle labels       | Every catalog entry is matched to an exact official source: its Microsoft 365 Roadmap `statusRecord`, an Azure Updates record, or an adjudicated Learn or changelog page. Sources are re-fetched and compared with the stored decision and baseline. | Verified, Changed, Broken, or Unverified      |
| Roadmap records              | Each record in `roadmap.js` is read from the official Microsoft 365 Roadmap feed. Status, Preview and general availability months, modified date, clouds, platforms, and title are compared field by field.                                          | Changed, with the feed value as evidence      |
| Links                        | Every external link on the page is requested: HTTP status, redirect chain, destination, section anchors, and whether the page title still matches the link's description.                                                                            | Broken, Changed (moved, anchor, title), or OK |
| Product names                | Display text is checked against a short list of official names and spellings (for example Microsoft 365 Copilot, Copilot Studio, Microsoft Foundry, GitHub Copilot) and a list of retired names. Source titles quoted verbatim are excluded.         | Changed                                       |
| Preview audit and data tests | `lifecycleReport` (every Preview-bearing field has a recorded disposition) and the existing `test:copilot-releases` and `test:roadmap` tests.                                                                                                        | Changed (high) if they fail                   |
| Evidence age and consistency | Adjudication dates older than 30 days, and page-level claims such as the product count.                                                                                                                                                              | Unverified or Changed                         |
| Newer upstream activity      | New GitHub changelog entries about Copilot and recently modified, untracked Microsoft 365 Roadmap records mentioning Copilot since the last review.                                                                                                  | Listed for review; never counted as a finding |

Every finding cites the source URL and the exact evidence (the feed values or
the quoted sentence), so you can confirm it by hand.

**Result vocabulary.** **Verified**: a deterministic check against an official
source succeeded this run. **Corroborated**: a sentence on the product's own
documentation page names it and states the lifecycle, found by text match or by
the judgment step; the quote is matched word for word on the page.
**Changed**: an official source disagrees with, or has changed since, the page.
**Broken**: a source or link no longer resolves. **Unverified**: no exact
official source proves the label, or the source could not be read this run.
Severity is high (label or status contradicts a source, or a link is gone),
medium (source updated after adjudication, outdated name, anchor missing,
judgment-step contradiction), or low (moved link, retitled record,
capitalization, content changed with no date to compare). A pull request or
issue is opened or updated only for high and medium findings or when a patch
exists.

### The judgment step (optional)

For entries that no deterministic check settles, the workflow can ask an Azure
OpenAI chat deployment whether excerpts copied from the entry's documentation
page support the label. The model sees only those excerpts. Its answer is used
only when its quote appears word for word in the excerpts and says something
consistent with its verdict; anything else is discarded. A contradiction is a
finding that cites the quote and URL for a person to confirm. The model never
edits the page.

### Reports and the tracking pull request

- **Run summary.** The full report is written to the run's summary page and
  attached as the `copilot-platform-verification` artifact for 30 days
  (`report.json`, `report.md`, `proposed.patch`, and the tracker bodies).
- **One tracker.** When there are high or medium findings or a patch, the
  `publish` job opens one **draft** pull request on the fixed branch
  `automation/copilot-platform-accuracy`, or updates it the next week. If the
  pull request cannot be created, it uses a single tracking issue instead. It
  never opens a second tracker while one is open. If a person has pushed
  commits to the bot branch, the workflow does not overwrite them and only
  updates the description.
- **Proposed corrections.** When the official roadmap feed disagrees with
  `roadmap.js`, the patch copies the feed's status, months, modified date, and
  clouds/platforms into the record, and updates the catalog label in `index.html`
  for entries that follow that record through `statusRecord`. Before proposing it,
  the workflow applies it to a clean copy, checks that the files still load, and
  runs `test:copilot-releases` and `test:roadmap`. Some tests pin the previous
  values (for example the Preview and GA months of one record); when they fail
  only for that reason, the pull request lists them so you can update the
  assertions. The patch never rewrites the scoped `note` text or the `checked`
  dates: reread each note, then update the dates, after you have confirmed the
  source.
- Checks do not start automatically on a pull request opened with the workflow
  token. Close and reopen the pull request to run them.

### Setup

1. **Allow the pull request.** Settings > Actions > General > Workflow
   permissions > **Allow GitHub Actions to create and approve pull requests**.
   Without it the workflow opens an issue instead.
2. **Optional judgment step.** It reuses the setup from
   [Auto-generating blog hero images](#auto-generating-blog-hero-images): the
   secrets `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, the
   variables `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_CHAT_DEPLOYMENT` (or a
   secret with that name), and optionally `AZURE_OPENAI_API_VERSION`. The identity
   needs the **Cognitive Services OpenAI User** role. Without these the other
   checks still run and the report says the judgment step was skipped. The
   federated credential trusts `main`, so manual runs from other branches skip it.

The workflow uses `contents: read` everywhere except the `publish` job
(`contents`, `pull-requests`, and `issues` write, used only to push the bot
branch and manage the tracker). `id-token: write` is granted only to the
read-only `verify` job.

### Run it manually

- **From GitHub:** Actions > Verify Copilot platform chart > Run workflow. Check
  **dry_run** to get the report and artifact without creating or updating a
  pull request or issue. Uncheck **use_llm** to skip the judgment step.
- **From your machine** (reads public official sources only; writes nothing
  outside the output folder and never touches GitHub):

  ```bash
  npm run verify:platform -- --no-llm --out verify-output
  ```

  Other options: `--skip-links`, `--skip-upstream`, `--skip-tests`,
  `--llm-limit <n>`, `--concurrency <n>`, `--fail-on-findings`. A full run takes
  about three minutes. For the judgment step locally, run `az login` and set
  `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_CHAT_DEPLOYMENT` in `.env.local`.

### Maintaining it

- `npm run test:platform-verify` covers the checks, the report, the patch gate,
  and the publication rules with stubbed network and GitHub commands. It also
  runs in `npm test`.
- After you review a flagged source, refresh its fingerprint in
  `scripts/fixtures/copilot-lifecycle-sources.json` as described in
  [Copilot platform release evidence](#copilot-platform-release-evidence).
- Add a product to the official-name check in
  `scripts/lib/platform-names.mjs` only when you are certain of its exact
  spelling. Verify names with Microsoft Learn first.

## License

MIT © Russ Rimmerman
