// Orchestrates the weekly verification of /copilot-agentic-platform/. All I/O
// that varies (network, the judgment model, the test runner) is injected, so the
// same code path runs in CI, on a laptop, and in unit tests.

import {
  fetchOfficial,
  fingerprint,
  lifecycleReport,
  refreshEvidence,
} from "../copilot-lifecycle.mjs";
import {
  applyReleaseReviews,
  releaseReviews,
  releaseSources,
  releasesChecked,
} from "../../public/copilot-agentic-platform/releases.js";
import {
  featureRoadmapLinks,
  previewChecked,
} from "../../public/copilot-agentic-platform/preview-audit.js";
import {
  roadmap,
  roadmapStatus,
  roadmapUrl,
} from "../../public/copilot-agentic-platform/roadmap.js";
import {
  checkLinks,
  classifyUrl,
  collectPageUrls,
  collapse,
  decodeEntities,
  splitFragment,
} from "./platform-links.mjs";
import { checkNames, collectDisplayStrings } from "./platform-names.mjs";
import { analyzeRoadmap, buildRoadmapPatch } from "./platform-roadmap.mjs";
import {
  LABEL_MEANING,
  corroborateByText,
  runLlmChecks,
} from "./platform-llm.mjs";
import {
  buildReport,
  categorizeItems,
  finding,
  itemFindings,
  linkFindings,
  nameFindings,
  roadmapFindings,
} from "./platform-report.mjs";

const DAY = 86400000;
const STALE_AFTER_DAYS = 30;
const CHANGELOG_FEED = "https://blog.github.com/changelog/feed/";

// Mirrors the baseline comparison in scripts/copilot-releases-report.mjs: a
// stored fingerprint is drift detection, never an approval.
export function applyBaseline(results, baseline) {
  for (const result of results) {
    if (!result.observed) continue;
    const observed = fingerprint(JSON.stringify(result.observed));
    result.fingerprint = observed;
    if (!baseline[result.url]) result.outcome = "unreviewed-source";
    else if (baseline[result.url] !== observed) {
      result.outcome = "changed-review-required";
    }
  }
}

export function parseChangelogFeed(xml) {
  const text = value =>
    collapse(
      decodeEntities((value ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    );
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)].map(match => {
    const field = name =>
      match[1].match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`))?.[1];
    const published = new Date(text(field("pubDate")));
    return {
      title: text(field("title")),
      url: text(field("link")),
      published: Number.isNaN(published.getTime())
        ? null
        : published.toISOString().slice(0, 10),
      categories: [
        ...match[1].matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g),
      ].map(c => text(c[1])),
    };
  });
}

async function scanUpstream({ fetcher, trackedRoadmapIds }) {
  const result = { changelog: [], roadmap: [], errors: [] };
  try {
    const { text } = await fetchOfficial(CHANGELOG_FEED, fetcher);
    result.changelog = parseChangelogFeed(text)
      .filter(
        entry =>
          entry.published &&
          entry.published > releasesChecked &&
          /copilot/i.test([entry.title, ...entry.categories].join(" "))
      )
      .toSorted((a, b) => b.published.localeCompare(a.published))
      .slice(0, 15);
  } catch (error) {
    result.errors.push(`GitHub changelog: ${error.message}`);
  }
  try {
    const url = new URL(
      "https://www.microsoft.com/releasecommunications/api/v2/m365"
    );
    url.searchParams.set(
      "$filter",
      `modified gt ${roadmap.checked}T00:00:00Z and contains(title,'Copilot')`
    );
    url.searchParams.set("$orderby", "modified desc");
    url.searchParams.set("$top", "60");
    const { text } = await fetchOfficial(url.href, fetcher);
    result.roadmap = (JSON.parse(text).value ?? [])
      .filter(
        record =>
          /^\d+$/.test(String(record.id)) &&
          !trackedRoadmapIds.has(String(record.id))
      )
      .slice(0, 15)
      .map(record => ({
        id: String(record.id),
        title: String(record.title ?? ""),
        // Feed values are shown as data; anything unexpected is not echoed.
        status: /^[A-Za-z ]{1,30}$/.test(String(record.status))
          ? String(record.status)
          : "unrecognized",
        modified: /^\d{4}-\d{2}-\d{2}/.test(String(record.modified))
          ? String(record.modified).slice(0, 10)
          : "unknown date",
        url: roadmapUrl(String(record.id)),
      }));
  } catch (error) {
    result.errors.push(`Microsoft 365 Roadmap: ${error.message}`);
  }
  return result;
}

function consistencyFindings({ catalog, products, enrichmentDoc }) {
  const findings = [];
  if (catalog.meta.total !== products.length) {
    findings.push(
      finding({
        key: "consistency:total",
        check: "consistency",
        category: "changed",
        severity: "medium",
        subject: "catalog.meta.total",
        title: `The page states ${catalog.meta.total} products but the catalog contains ${products.length}.`,
        proposal: `Set meta.total to ${products.length}.`,
        sources: [
          {
            url: null,
            evidence: `meta.total=${catalog.meta.total}; counted ${products.length}`,
          },
        ],
      })
    );
  }
  const asOf = Date.parse(`${catalog.meta.asOf} UTC`);
  const generated = Date.parse(`${enrichmentDoc.generated} UTC`);
  if (
    Number.isFinite(asOf) &&
    Number.isFinite(generated) &&
    asOf !== generated
  ) {
    findings.push(
      finding({
        key: "consistency:as-of",
        check: "consistency",
        category: "changed",
        severity: "low",
        subject: "catalog.meta.asOf",
        title:
          "The catalog snapshot date and the enrichment generated date differ.",
        sources: [
          {
            url: null,
            evidence: `asOf=${catalog.meta.asOf}; generated=${enrichmentDoc.generated}`,
          },
        ],
      })
    );
  }
  return findings;
}

function lifecycleFindings(lifecycle) {
  const stale = lifecycle.issues.filter(issue =>
    /^Stale or invalid/.test(issue)
  );
  const other = lifecycle.issues.filter(
    issue => !/^Stale or invalid/.test(issue)
  );
  const findings = other.map(issue =>
    finding({
      key: `audit:${issue}`,
      check: "preview-audit",
      category: "changed",
      severity: "high",
      subject: "preview audit",
      title: issue,
      sources: [{ url: null, evidence: issue }],
    })
  );
  findings.push(
    ...lifecycle.unaccounted.map(path =>
      finding({
        key: `audit:unaccounted:${path}`,
        check: "preview-audit",
        category: "changed",
        severity: "high",
        subject: path,
        title: "A Preview-bearing field has no recorded disposition.",
        sources: [{ url: null, evidence: path }],
      })
    )
  );
  if (stale.length) {
    findings.push(
      finding({
        key: "audit:stale-evidence",
        check: "evidence-age",
        category: "unverified",
        severity: "medium",
        subject: "adjudication dates",
        title: `${stale.length} evidence record(s) were last adjudicated more than ${STALE_AFTER_DAYS} days ago.`,
        proposal:
          "Re-read the cited sources and update each record's checked date.",
        sources: [{ url: null, evidence: stale.slice(0, 6).join("; ") }],
      })
    );
  }
  return findings;
}

const daysSince = (date, now) =>
  Math.floor((now - new Date(`${date}T00:00:00Z`)) / DAY);

export async function verifyPlatform({
  platform,
  sources,
  fetcher = fetch,
  chat = null,
  llmDisabledReason = "not configured",
  llmLimit = Infinity,
  baseline = {},
  now = new Date(),
  runTests = null,
  concurrency = 6,
  checkExternalLinks = true,
  scanUpstreamActivity = true,
  sleep,
  commit = null,
  runUrl = null,
  log = () => {},
}) {
  const { html, catalog, enrichment } = platform;
  const enrichmentDoc = {
    generated:
      html.match(/id="enrichment-data">\{"generated":"([^"]+)"/)?.[1] ?? "",
  };
  const rawProducts = new Map();
  const layerOf = new Map();
  for (const layer of catalog.layers) {
    for (const family of layer.families) {
      for (const product of family.products) {
        rawProducts.set(product.id, product);
        layerOf.set(product.id, layer.id);
      }
    }
  }
  const displayed = structuredClone(catalog);
  applyReleaseReviews(displayed);
  const products = displayed.layers.flatMap(layer =>
    layer.families.flatMap(family =>
      family.products.map(product => ({ ...product, layer: layer.id }))
    )
  );

  log("Auditing Preview inventory");
  const lifecycle = lifecycleReport(catalog, enrichment, now);

  log("Refreshing official evidence (roadmap, Azure Updates, review sources)");
  const refresh = await refreshEvidence(fetcher);
  applyBaseline(refresh.results, baseline);
  const rowsByUrl = new Map();
  const azureRows = new Map();
  for (const row of refresh.results) {
    if (row.kind === "documentation") rowsByUrl.set(row.url, row);
    if (row.kind === "azure") azureRows.set(row.id, row);
  }
  const rowFor = url => {
    const exact = rowsByUrl.get(url);
    if (exact) return exact;
    const azure =
      /^https:\/\/azure\.microsoft\.com\/en-us\/updates\?id=(\d+)$/.exec(url);
    return azure ? azureRows.get(azure[1]) : undefined;
  };

  const analysis = analyzeRoadmap({
    records: roadmap.records,
    items: roadmap.items,
    rows: refresh.results,
    statusMap: roadmapStatus,
    products: rawProducts,
  });
  const analyses = new Map(analysis.analyses.map(a => [a.id, a]));

  const owners = collectPageUrls({
    html,
    catalog,
    enrichment,
    reviews: releaseReviews,
    sources: releaseSources,
    roadmapIds: [
      ...Object.keys(roadmap.records),
      ...Object.values(featureRoadmapLinks).flat(),
    ],
  });
  const linkStats = {
    checked: 0,
    ok: 0,
    moved: 0,
    broken: 0,
    fragmentMissing: 0,
    titleDrift: 0,
    unreachable: 0,
    insecure: 0,
    viaRefresh: 0,
    roadmapRecords: 0,
    skipped: 0,
  };
  const toCheck = [];
  for (const url of owners.keys()) {
    const kind = classifyUrl(url);
    if (kind.kind === "skip") linkStats.skipped++;
    else if (kind.kind === "roadmap-ui") linkStats.roadmapRecords++;
    else if (rowFor(url) && rowFor(url).outcome !== "failed")
      linkStats.viaRefresh++;
    else toCheck.push(url);
  }
  linkStats.checked =
    toCheck.length + linkStats.viaRefresh + linkStats.roadmapRecords;
  const expectedTitles = new Map(
    Object.values(enrichment)
      .filter(item => item.learn?.url && item.learn?.title)
      .map(item => [splitFragment(item.learn.url).base, item.learn.title])
  );
  let linkResults = [];
  if (checkExternalLinks) {
    log(`Checking ${toCheck.length} external links`);
    linkResults = await checkLinks(toCheck, {
      fetcher,
      concurrency,
      expectedTitles,
      ...(sleep ? { sleep } : {}),
    });
  } else {
    linkStats.checked -= toCheck.length;
  }
  for (const result of linkResults) {
    const key =
      result.outcome === "fragment-missing"
        ? "fragmentMissing"
        : result.outcome === "title-drift"
          ? "titleDrift"
          : result.outcome;
    linkStats[key] = (linkStats[key] || 0) + 1;
  }
  const linkByUrl = new Map(linkResults.map(r => [r.url, r]));
  const linkFor = url => linkByUrl.get(url);

  const context = {
    reviews: releaseReviews,
    roadmapItems: roadmap.items,
    analyses,
    statusMap: roadmapStatus,
    rowFor,
    linkFor,
    llm: { enabled: false, verdicts: new Map() },
  };
  let items = categorizeItems(products, context);

  // Judgment step: only entries nothing deterministic could settle. A quoted
  // sentence that names the product is tried first; the model sees only what
  // that pass could not settle.
  let llm = {
    enabled: false,
    reason: llmDisabledReason,
    stats: emptyLlmStats(),
  };
  const verdicts = new Map();
  const eligible = [];
  for (const item of items) {
    if (item.reasonCode !== "no-exact-source" || !LABEL_MEANING[item.label])
      continue;
    const learn = enrichment[item.id]?.learn;
    if (!learn?.url) continue;
    const link = linkFor(learn.url);
    const row = rowFor(learn.url);
    const excerpts =
      link?.evidence?.excerpts ??
      (row?.observed
        ? [
            ...row.observed.availabilityExcerpts,
            ...row.observed.previewExcerpts,
          ]
            .map(collapse)
            .slice(0, 12)
        : []);
    if (!excerpts.length) continue;
    const candidate = {
      id: item.id,
      name: item.name,
      claim: item.label,
      url: learn.url,
      pageTitle: link?.pageTitle ?? learn.title ?? null,
      excerpts,
      match: learn.match,
    };
    const text = corroborateByText(candidate);
    if (text) verdicts.set(item.id, { ...text, url: learn.url });
    else eligible.push(candidate);
  }
  if (chat) {
    log(`Running the judgment step on ${eligible.length} entries`);
    const judged = await runLlmChecks({
      items: eligible,
      chat,
      limit: llmLimit,
    });
    for (const [id, verdict] of judged.verdicts) verdicts.set(id, verdict);
    llm = { enabled: true, reason: null, stats: judged.stats };
  }
  context.llm = { enabled: Boolean(chat), verdicts };
  items = categorizeItems(products, context);
  const names = checkNames(
    collectDisplayStrings({
      catalog,
      enrichment,
      reviews: releaseReviews,
      roadmapItems: roadmap.items,
      html,
    })
  );
  const nameKeys = new Set();
  const uniqueNames = names.filter(entry => {
    const key = `${entry.kind}:${entry.path}:${entry.found}`;
    return nameKeys.has(key) ? false : nameKeys.add(key);
  });

  const tests = runTests
    ? await runTests()
    : { ran: false, passed: null, output: "" };
  const findings = [
    ...itemFindings(items),
    ...linkFindings(linkResults, owners),
    ...roadmapFindings(analysis.analyses),
    ...nameFindings(uniqueNames),
    ...lifecycleFindings(lifecycle),
    ...consistencyFindings({ catalog, products, enrichmentDoc }),
  ];
  if (tests.ran && !tests.passed) {
    findings.push(
      finding({
        key: "tests:data",
        check: "preview-audit",
        category: "changed",
        severity: "high",
        subject: "npm run test:copilot-releases / test:roadmap",
        title: "The existing release and roadmap data tests fail.",
        sources: [{ url: null, evidence: tests.output.slice(-600) }],
      })
    );
  }

  let upstream = null;
  if (scanUpstreamActivity) {
    log("Scanning for newer upstream activity");
    upstream = await scanUpstream({
      fetcher,
      trackedRoadmapIds: new Set(Object.keys(roadmap.records)),
    });
  }

  const patch = buildPatch({ analysis, sources });
  const evidenceAge = Object.fromEntries(
    [
      ["releasesChecked", releasesChecked],
      ["roadmapChecked", roadmap.checked],
      ["previewChecked", previewChecked],
    ].map(([name, date]) => [name, { date, days: daysSince(date, now) }])
  );
  const report = buildReport({
    generatedAt: now.toISOString(),
    commit,
    runUrl,
    items,
    linkResults,
    linkStats,
    findings,
    lifecycle,
    tests,
    llm,
    upstream,
    patch: patch.summary,
    evidenceAge,
    caveats: checkExternalLinks
      ? []
      : ["External link checking was skipped for this run."],
  });
  return { report, patch };
}

const emptyLlmStats = () => ({
  eligible: 0,
  requested: 0,
  answered: 0,
  failures: 0,
  supports: 0,
  contradicts: 0,
  noEvidence: 0,
  rejected: 0,
  skippedByLimit: 0,
});

function buildPatch({ analysis, sources }) {
  const { recordFixes, catalogFixes } = analysis;
  if (!sources || (!recordFixes.length && !catalogFixes.length)) {
    return {
      files: null,
      summary: { applied: [], skipped: [], rejected: null, reviewNotes: [] },
    };
  }
  const built = buildRoadmapPatch({
    roadmapSource: sources.roadmapSource,
    indexSource: sources.indexSource,
    recordFixes,
    catalogFixes,
  });
  const touched = new Set(recordFixes.map(fix => fix.id));
  const reviewNotes = Object.entries(roadmap.items)
    .filter(([, item]) => item.records.some(id => touched.has(id)))
    .map(([id, item]) => ({ id, note: item.note }));
  return {
    files: built.applied.length
      ? { roadmap: built.roadmap, index: built.index }
      : null,
    summary: {
      applied: built.applied,
      skipped: built.skipped,
      rejected: null,
      reviewNotes,
    },
  };
}
