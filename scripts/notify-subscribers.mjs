// Emails Kit subscribers when a blog post goes live.
//
// Finds posts that changed from draft (or missing) to live between two commits,
// then creates one Kit broadcast per post through the Kit API v4.
//
// Usage:
//   node scripts/notify-subscribers.mjs --before <sha> --after <sha> [--mode <mode>]
//   node scripts/notify-subscribers.mjs --slug <post-slug> [--mode <mode>]
//
// Modes (--mode, or KIT_NOTIFY_MODE, default "draft"):
//   dry-run  print what would be created; never calls Kit
//   draft    create an unsent draft broadcast in Kit for review
//   send     schedule the broadcast to send after a short delay (cancelable in Kit)
//
// Environment:
//   KIT_API_KEY                required unless the mode is dry-run
//   SITE_URL                   default https://www.russrimmerman.com
//   KIT_EMAIL_TEMPLATE_ID      optional numeric Kit email template ID
//   KIT_SEND_DELAY_MINUTES     send mode only, 5-1440, default 15

import { execFileSync } from "node:child_process";
import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseDraftValue } from "./lib/frontmatter.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const BLOG_DIR = "src/content/blog";
const KIT_API_BASE = "https://api.kit.com/v4";
const DEFAULT_SITE_URL = "https://www.russrimmerman.com";
const DEFAULT_SEND_DELAY_MINUTES = 15;
const MAX_POSTS_PER_RUN = 3;
const MODES = new Set(["dry-run", "draft", "send"]);

export function parseFrontmatterFields(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].trim();
  }
  return fields;
}

function readString(raw) {
  if (raw === undefined) return "";
  if (raw.startsWith('"')) {
    try {
      return JSON.parse(raw);
    } catch {
      // Fall through to the lenient unquote below.
    }
  }
  if (raw.startsWith("'") && raw.endsWith("'")) {
    return raw.slice(1, -1).replaceAll("''", "'");
  }
  return raw.replace(/^["']|["']$/g, "");
}

export function parsePost(slug, source) {
  const fields = source ? parseFrontmatterFields(source) : null;
  if (!fields) return null;
  return {
    slug,
    title: readString(fields.title),
    description: readString(fields.description),
    // A missing flag means live (the schema default). A value that is not a
    // YAML boolean is treated as a draft so it is never announced by mistake.
    draft:
      fields.draft !== undefined && parseDraftValue(fields.draft) !== false,
  };
}

function slugForFile(file) {
  return file.slice(BLOG_DIR.length + 1).replace(/\.mdx?$/, "");
}

export function findNewlyLivePosts(before, after, git) {
  const posts = [];
  for (const file of git.changedFiles(before, after)) {
    if (!/\.mdx?$/.test(file)) continue;
    const slug = slugForFile(file);
    const current = parsePost(slug, git.show(after, file));
    if (!current || current.draft) continue;
    const previous = parsePost(slug, git.show(before, file));
    if (previous && !previous.draft) continue;
    posts.push(current);
  }
  return posts;
}

function assertSafeRevision(value, label) {
  if (!value || value.startsWith("-")) {
    throw new Error(
      `${label} must be a commit SHA or ref, received "${value}"`
    );
  }
}

const realGit = {
  changedFiles(before, after) {
    assertSafeRevision(before, "--before");
    assertSafeRevision(after, "--after");
    const output = execFileSync(
      "git",
      [
        "diff",
        "--name-only",
        "--diff-filter=AM",
        "-z",
        before,
        after,
        "--",
        BLOG_DIR,
      ],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
    );
    return output.split("\0").filter(Boolean);
  },
  // A missing file at that revision means the post did not exist yet.
  show(rev, file) {
    try {
      return execFileSync("git", ["show", `${rev}:${file}`], {
        cwd: ROOT,
        encoding: "utf8",
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      return null;
    }
  },
};

export function postUrl(siteUrl, slug) {
  return `${siteUrl.replace(/\/+$/, "")}/blog/${slug}/`;
}

export function broadcastDescription(slug) {
  return `Blog post: ${slug}`;
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildBroadcast(
  post,
  { siteUrl, mode, sendDelayMinutes, templateId, now = new Date() }
) {
  const url = postUrl(siteUrl, post.slug);
  const payload = {
    subject: post.title,
    preview_text: post.description,
    description: broadcastDescription(post.slug),
    content: [
      `<h2>${escapeHtml(post.title)}</h2>`,
      `<p>${escapeHtml(post.description)}</p>`,
      `<p><a href="${escapeHtml(url)}">Read the full post</a></p>`,
    ].join("\n"),
    public: false,
    send_at:
      mode === "send"
        ? new Date(now.getTime() + sendDelayMinutes * 60_000).toISOString()
        : null,
  };
  if (templateId) payload.email_template_id = templateId;
  return payload;
}

export function createKitClient({
  apiKey,
  fetchImpl = fetch,
  timeoutMs = 20_000,
}) {
  async function request(method, pathAndQuery, body) {
    const response = await fetchImpl(`${KIT_API_BASE}${pathAndQuery}`, {
      method,
      headers: {
        "X-Kit-Api-Key": apiKey,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // Non-JSON error bodies are reported from the raw text below.
    }
    if (!response.ok) {
      const detail = Array.isArray(data?.errors)
        ? data.errors.join("; ")
        : text.slice(0, 200);
      throw new Error(
        `Kit ${method} ${pathAndQuery.split("?")[0]} failed (${response.status}): ${detail}`
      );
    }
    return data;
  }

  return {
    async findBroadcastByDescription(description) {
      let cursor = null;
      for (let page = 0; page < 20; page += 1) {
        const query = new URLSearchParams({ slim: "true", per_page: "500" });
        if (cursor) query.set("after", cursor);
        const data = await request("GET", `/broadcasts?${query}`);
        const match = data?.broadcasts?.find(
          broadcast => broadcast.description === description
        );
        if (match) return match;
        if (!data?.pagination?.has_next_page) return null;
        cursor = data.pagination.end_cursor;
      }
      throw new Error(
        "Could not finish checking Kit broadcasts for duplicates"
      );
    },
    async createBroadcast(payload) {
      const data = await request("POST", "/broadcasts", payload);
      return data.broadcast;
    },
  };
}

export async function waitForLive(
  url,
  {
    fetchImpl = fetch,
    attempts = 30,
    delayMs = 20_000,
    sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  } = {}
) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) return true;
    } catch {
      // Network errors during a deploy are expected; retry.
    }
    if (attempt < attempts) await sleep(delayMs);
  }
  return false;
}

export async function notifyPosts({
  posts,
  mode,
  siteUrl,
  sendDelayMinutes,
  templateId,
  kit,
  waitForLiveImpl = waitForLive,
  log = console.log,
  now = new Date(),
}) {
  if (posts.length === 0) {
    log("No posts went live in this change.");
    return [];
  }
  if (posts.length > MAX_POSTS_PER_RUN) {
    throw new Error(
      `Refusing to notify for ${posts.length} posts at once (limit ${MAX_POSTS_PER_RUN}): ${posts
        .map(post => post.slug)
        .join(
          ", "
        )}. Run the Notify subscribers workflow once per post instead.`
    );
  }

  const results = [];
  for (const post of posts) {
    const payload = buildBroadcast(post, {
      siteUrl,
      mode,
      sendDelayMinutes,
      templateId,
      now,
    });
    const url = postUrl(siteUrl, post.slug);

    if (mode === "dry-run") {
      log(
        `[dry-run] Would create a broadcast for ${post.slug}: "${payload.subject}" linking to ${url}`
      );
      results.push({ slug: post.slug, outcome: "dry-run" });
      continue;
    }

    const existing = await kit.findBroadcastByDescription(payload.description);
    if (existing) {
      log(
        `Skipping ${post.slug}: Kit already has broadcast ${existing.id} for it.`
      );
      results.push({
        slug: post.slug,
        outcome: "skipped",
        broadcastId: existing.id,
      });
      continue;
    }

    if (mode === "send" && !(await waitForLiveImpl(url))) {
      throw new Error(
        `${url} did not return a successful response in time, so ${post.slug} was not emailed.`
      );
    }

    const broadcast = await kit.createBroadcast(payload);
    log(
      mode === "send"
        ? `Scheduled Kit broadcast ${broadcast.id} for ${post.slug} to send at ${payload.send_at}.`
        : `Created draft Kit broadcast ${broadcast.id} for ${post.slug}.`
    );
    results.push({
      slug: post.slug,
      outcome: mode === "send" ? "scheduled" : "draft",
      broadcastId: broadcast.id,
      sendAt: payload.send_at,
    });
  }
  return results;
}

function parseArguments(argv) {
  const options = {};
  const names = new Set(["before", "after", "slug", "mode"]);
  for (let index = 0; index < argv.length; index += 1) {
    const match = /^--(\w+)$/.exec(argv[index]);
    if (!match || !names.has(match[1])) {
      throw new Error(`unknown argument: ${argv[index]}`);
    }
    options[match[1]] = argv[(index += 1)];
  }
  return options;
}

async function loadPostBySlug(slug) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_/-]*$/.test(slug) || slug.includes("..")) {
    throw new Error(`invalid post slug "${slug}"`);
  }
  for (const extension of [".mdx", ".md"]) {
    try {
      const source = await readFile(
        path.join(ROOT, BLOG_DIR, `${slug}${extension}`),
        "utf8"
      );
      const post = parsePost(slug, source);
      if (!post) throw new Error(`${slug} is missing a frontmatter block`);
      if (post.draft) {
        throw new Error(`${slug} is still a draft, so it will not be emailed`);
      }
      return post;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw new Error(`no post matches slug "${slug}"`);
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const env = process.env;

  const mode = options.mode || env.KIT_NOTIFY_MODE || "draft";
  if (!MODES.has(mode)) {
    throw new Error(`mode must be one of: ${[...MODES].join(", ")}`);
  }

  const delayRaw = env.KIT_SEND_DELAY_MINUTES || DEFAULT_SEND_DELAY_MINUTES;
  const sendDelayMinutes = Number(delayRaw);
  if (
    !Number.isInteger(sendDelayMinutes) ||
    sendDelayMinutes < 5 ||
    sendDelayMinutes > 1440
  ) {
    throw new Error(
      "KIT_SEND_DELAY_MINUTES must be a whole number from 5 to 1440"
    );
  }

  const templateRaw = env.KIT_EMAIL_TEMPLATE_ID || "";
  if (templateRaw && !/^\d+$/.test(templateRaw)) {
    throw new Error("KIT_EMAIL_TEMPLATE_ID must be a numeric Kit template ID");
  }

  let posts;
  if (options.slug) {
    posts = [await loadPostBySlug(options.slug)];
  } else {
    if (!options.before || /^0+$/.test(options.before)) {
      console.log("No previous commit to compare against; nothing to notify.");
      return;
    }
    if (!options.after) throw new Error("--after is required with --before");
    posts = findNewlyLivePosts(options.before, options.after, realGit);
  }

  const apiKey = env.KIT_API_KEY;
  if (mode !== "dry-run" && posts.length > 0 && !apiKey) {
    throw new Error("KIT_API_KEY is required unless the mode is dry-run");
  }

  const results = await notifyPosts({
    posts,
    mode,
    siteUrl: env.SITE_URL || DEFAULT_SITE_URL,
    sendDelayMinutes,
    templateId: templateRaw ? Number(templateRaw) : undefined,
    kit: apiKey ? createKitClient({ apiKey }) : null,
  });

  if (env.GITHUB_STEP_SUMMARY && results.length > 0) {
    const lines = [
      "### Subscriber notifications",
      "",
      ...results.map(
        result =>
          `- \`${result.slug}\`: ${result.outcome}${
            result.broadcastId ? ` (Kit broadcast ${result.broadcastId})` : ""
          }`
      ),
      "",
    ];
    await appendFile(env.GITHUB_STEP_SUMMARY, lines.join("\n"));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
