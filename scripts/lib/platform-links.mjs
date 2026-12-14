// Link and page-evidence helpers for the weekly Copilot platform verification
// (`scripts/verify-copilot-platform.mjs`). Network access always goes through an
// injectable `fetcher` so every outcome can be unit tested offline.

import { setTimeout as delay } from "node:timers/promises";
import { roadmapUrl } from "../../public/copilot-agentic-platform/roadmap.js";

export const USER_AGENT =
  "russrimm-blog-copilot-platform-verifier (+https://github.com/russrimm/Russ-Rimmerman-Blog)";

const NAMESPACE_HOSTS = new Set(["www.w3.org", "schema.org", "localhost"]);
const OWN_HOSTS = new Set(["www.russrimmerman.com", "russrimmerman.com"]);
const ROADMAP_UI =
  /^https:\/\/www\.microsoft\.com\/microsoft-365\/roadmap\?id=(\d+)$/;
const URL_PATTERN = /https?:\/\/[^\s"'<>)\]\\`]+/g;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const PERMANENT_REDIRECTS = new Set([301, 308]);
const TRANSIENT_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name) => {
    if (name[0] === "#") {
      const code =
        name[1].toLowerCase() === "x"
          ? parseInt(name.slice(2), 16)
          : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

export const collapse = text => text.replace(/\s+/g, " ").trim();

export function extractUrls(text) {
  const urls = [];
  for (const match of String(text).matchAll(URL_PATTERN)) {
    const url = match[0].replace(/[.,;:!?]+$/, "");
    try {
      new URL(url);
      urls.push(url);
    } catch {
      // Not a URL after all (for example, a truncated template string).
    }
  }
  return urls;
}

export function splitFragment(url) {
  const index = url.indexOf("#");
  return index === -1
    ? { base: url, fragment: null }
    : { base: url.slice(0, index), fragment: url.slice(index + 1) || null };
}

export function classifyUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { kind: "skip", reason: "not a valid URL" };
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { kind: "skip", reason: "not an HTTP(S) link" };
  }
  if (NAMESPACE_HOSTS.has(parsed.hostname)) {
    return { kind: "skip", reason: "XML or schema namespace, not a link" };
  }
  if (OWN_HOSTS.has(parsed.hostname)) {
    return { kind: "skip", reason: "own site, not an external source" };
  }
  const roadmap = ROADMAP_UI.exec(url);
  if (roadmap) return { kind: "roadmap-ui", id: roadmap[1] };
  return { kind: "check" };
}

// Every URL the page can send a reader to, with the places that reference it.
export function collectPageUrls({
  html,
  catalog,
  enrichment,
  reviews,
  sources,
  roadmapIds,
}) {
  const urls = new Map();
  const add = (url, owner) => {
    if (!urls.has(url)) urls.set(url, new Set());
    urls.get(url).add(owner);
  };
  const scan = (value, owner) => {
    if (typeof value === "string") {
      for (const url of extractUrls(value)) add(url, owner);
    } else if (value && typeof value === "object") {
      for (const child of Object.values(value)) scan(child, owner);
    }
  };
  scan(catalog, "catalog");
  for (const [id, item] of Object.entries(enrichment)) {
    scan(item, `enrichment:${id}`);
  }
  for (const [id, review] of Object.entries(reviews)) {
    scan(review, `review:${id}`);
  }
  for (const [id, source] of Object.entries(sources)) {
    add(source.url, `source:${id}`);
  }
  for (const id of roadmapIds) add(roadmapUrl(id), `roadmap:${id}`);
  // The embedded JSON blocks were scanned above from their parsed form.
  const staticHtml = html.replace(
    /<script type="application\/json" id="(?:catalog|enrichment|icon)-data">[\s\S]*?<\/script>/g,
    ""
  );
  scan(decodeEntities(staticHtml), "page");
  return urls;
}

const SENTENCE_BREAK = /(?<=[.!?])\s+(?=[A-Z0-9"“(\[])/;
const LIFECYCLE_WORDS =
  /\b(?:preview|generally available|general availability|retir(?:e|es|ed|ing|ement)|deprecat(?:e|es|ed|ion)|end of support|sunset|frontier|rolling out|not yet available|coming soon)\b/i;
const LIFECYCLE_GA = /\bGA\b/;
const PRIORITY_WORDS =
  /\b(?:preview|generally available|general availability)\b/i;

const CLIP = "\u2026";

// Sentences that talk about lifecycle, copied verbatim so a human can search
// for them on the source page. A sentence longer than `width` is cut on word
// boundaries and marked with an ellipsis at each cut end, so a partial quote is
// never mistaken for a whole sentence.
export function lifecycleExcerpts(text, { max = 12, width = 300 } = {}) {
  const seen = new Set();
  const matches = [];
  for (const sentence of text.split(SENTENCE_BREAK)) {
    const trimmed = collapse(sentence);
    if (trimmed.length < 20 || seen.has(trimmed)) continue;
    if (!LIFECYCLE_WORDS.test(trimmed) && !LIFECYCLE_GA.test(trimmed)) continue;
    seen.add(trimmed);
    matches.push(trimmed);
  }
  const clipped = matches.map(sentence => {
    if (sentence.length <= width) return sentence;
    const at = Math.max(0, sentence.search(LIFECYCLE_WORDS));
    let start = Math.max(0, Math.min(at - 80, sentence.length - width));
    let end = Math.min(sentence.length, start + width);
    if (start > 0) {
      const space = sentence.indexOf(" ", start);
      if (space !== -1 && space < at) start = space + 1;
    }
    if (end < sentence.length) {
      const space = sentence.lastIndexOf(" ", end);
      if (space > at) end = space;
    }
    return `${start > 0 ? `${CLIP} ` : ""}${sentence.slice(start, end).trim()}${end < sentence.length ? ` ${CLIP}` : ""}`;
  });
  const ranked = [
    ...clipped.filter(s => PRIORITY_WORDS.test(s)),
    ...clipped.filter(s => !PRIORITY_WORDS.test(s)),
  ];
  return ranked.slice(0, max);
}

// Learn pages end with feedback prompts and link lists; they are not statements
// about the product.
const PAGE_FOOTER =
  /\s(?:Feedback\s+)?Was this page helpful\?|\sAdditional resources\s/;

const metaContent = (html, name) =>
  html.match(
    new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`, "i")
  )?.[1] ?? null;

export function extractPageEvidence(html, { fragment = null } = {}) {
  const innerText = markup =>
    collapse(decodeEntities(markup.replace(/<[^>]+>/g, " ")));
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const withoutChrome = html.replace(
    /<(script|style|nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,
    " "
  );
  const main =
    withoutChrome.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ??
    withoutChrome;
  let body = innerText(main);
  const footer = body.search(PAGE_FOOTER);
  if (footer > 200) body = body.slice(0, footer);
  return {
    title: title ? innerText(title) : null,
    h1: h1 ? innerText(h1) : null,
    updated: metaContent(html, "updated_at"),
    msDate: metaContent(html, "ms.date"),
    excerpts: lifecycleExcerpts(body),
    hasFragment: fragment
      ? new RegExp(
          `\\b(?:id|name)=["']${fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`
        ).test(html)
      : null,
    textLength: body.length,
  };
}

const normalizeTitle = value =>
  value
    .toLowerCase()
    .replace(/\s[-|–—]\s*microsoft (?:learn|docs)\s*$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// True when at least half of the expected title's words appear in the page's
// title or first heading. A loose check: it catches a link that now lands on a
// different article, not a reworded title.
export function titlesMatch(expected, candidates) {
  const wanted = new Set(
    normalizeTitle(expected)
      .split(" ")
      .filter(word => word.length > 2)
  );
  if (!wanted.size) return true;
  const pool = candidates.filter(Boolean).map(value => {
    return new Set(normalizeTitle(value).split(" "));
  });
  if (!pool.length) return true;
  return pool.some(words => {
    const hits = [...wanted].filter(word => words.has(word)).length;
    return hits / wanted.size >= 0.5;
  });
}

async function readText(response, limit = MAX_BODY_BYTES) {
  if (!response.body) return "";
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    chunks.push(chunk);
    bytes += chunk.length;
    if (bytes > limit) break;
  }
  return Buffer.concat(chunks).toString("utf8");
}

const retryAfterMs = response => {
  const seconds = Number(response.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds, 20) * 1000
    : null;
};

async function request(url, { fetcher, timeoutMs, retries, sleep }) {
  let failure;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetcher(url, {
        method: "GET",
        redirect: "manual",
        headers: {
          "user-agent": USER_AGENT,
          accept:
            "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (TRANSIENT_STATUSES.has(response.status) && attempt < retries) {
        await response.body?.cancel().catch(() => {});
        await sleep(retryAfterMs(response) ?? 1500 * (attempt + 1));
        continue;
      }
      return { response };
    } catch (error) {
      failure = error;
      if (attempt < retries) await sleep(1500 * (attempt + 1));
    }
  }
  return { error: failure };
}

const SEVERITY_ORDER = [
  "broken",
  "unreachable",
  "fragment-missing",
  "moved",
  "insecure",
  "title-drift",
  "ok",
];

// Resolve one link the way a reader's browser would, recording what is
// observable: status, redirect chain, final URL, anchor and title.
export async function checkLink(url, options = {}) {
  const {
    fetcher = fetch,
    expectedTitle = null,
    retries = 1,
    timeoutMs = 20000,
    maxRedirects = 5,
    sleep = delay,
  } = options;
  const { base, fragment } = splitFragment(url);
  const result = {
    url,
    outcome: "ok",
    status: null,
    finalUrl: base,
    chain: [],
    issues: [],
    pageTitle: null,
    evidence: null,
  };
  const fail = (outcome, detail) => {
    result.issues.push({ code: outcome, detail });
    result.outcome = outcome;
    return result;
  };
  if (new URL(base).protocol !== "https:") {
    result.issues.push({
      code: "insecure",
      detail: "The link uses HTTP rather than HTTPS.",
    });
  }
  let current = base;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const { response, error } = await request(current, {
      fetcher,
      timeoutMs,
      retries,
      sleep,
    });
    if (error) {
      return fail("unreachable", `Request failed: ${error.message}`);
    }
    result.status = response.status;
    if (REDIRECTS.has(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) {
        return fail(
          "unreachable",
          `HTTP ${response.status} without a Location header.`
        );
      }
      const next = new URL(location, current);
      result.chain.push({
        status: response.status,
        from: current,
        to: next.href,
      });
      if (next.protocol !== "https:") {
        return fail(
          "unreachable",
          `Redirected to a non-HTTPS URL: ${next.href}`
        );
      }
      current = next.href;
      continue;
    }
    result.finalUrl = current;
    if ([404, 410].includes(response.status)) {
      await response.body?.cancel().catch(() => {});
      return fail("broken", `HTTP ${response.status} at ${current}`);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return fail("unreachable", `HTTP ${response.status} at ${current}`);
    }
    const type = response.headers.get("content-type") || "";
    if (type.includes("html")) {
      let evidence;
      try {
        evidence = extractPageEvidence(await readText(response), { fragment });
      } catch (error) {
        // A body that stalls or is cut off must not end the whole run.
        return fail(
          "unreachable",
          `The page body could not be read: ${error.message}`
        );
      }
      result.evidence = evidence;
      result.pageTitle = evidence.h1 || evidence.title;
      if (fragment && evidence.hasFragment === false) {
        result.issues.push({
          code: "fragment-missing",
          detail: `The page has no element with id or name "${fragment}".`,
        });
      }
      if (
        expectedTitle &&
        !titlesMatch(expectedTitle, [evidence.title, evidence.h1])
      ) {
        result.issues.push({
          code: "title-drift",
          detail: `Expected a page about "${expectedTitle}" but found "${evidence.h1 || evidence.title}".`,
        });
      }
    } else {
      await response.body?.cancel().catch(() => {});
    }
    const permanent = result.chain.find(hop =>
      PERMANENT_REDIRECTS.has(hop.status)
    );
    if (permanent) {
      result.issues.push({
        code: "moved",
        detail: `Permanent redirect (HTTP ${permanent.status}) to ${current}`,
      });
    }
    result.outcome =
      result.issues
        .map(issue => issue.code)
        .toSorted(
          (a, b) => SEVERITY_ORDER.indexOf(a) - SEVERITY_ORDER.indexOf(b)
        )
        .at(0) ?? "ok";
    return result;
  }
  return fail("unreachable", `More than ${maxRedirects} redirects.`);
}

export async function mapPool(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await task(items[index], index);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

export async function checkLinks(urls, options = {}) {
  const { concurrency = 6, expectedTitles = new Map(), ...rest } = options;
  return mapPool(urls, concurrency, async url => {
    try {
      return await checkLink(url, {
        ...rest,
        expectedTitle: expectedTitles.get(splitFragment(url).base) ?? null,
      });
    } catch (error) {
      // One unexpected failure becomes one unreachable row, never a crash.
      return {
        url,
        outcome: "unreachable",
        status: null,
        finalUrl: url,
        chain: [],
        issues: [
          { code: "unreachable", detail: `Check failed: ${error.message}` },
        ],
        pageTitle: null,
        evidence: null,
      };
    }
  });
}
