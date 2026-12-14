// Turns raw observations into the weekly report: which chart items are
// verified, changed, broken, or unverifiable, and how to render that for a
// reader. Nothing here touches the network.

import { collapse } from "./platform-links.mjs";

export const CATEGORIES = [
  "verified",
  "corroborated",
  "changed",
  "broken",
  "unverified",
];
export const SEVERITY_RANK = { high: 3, medium: 2, low: 1, info: 0 };
export const AZURE_STATUS = {
  Launched: "ga",
  "In preview": "preview",
  "In development": "development",
};
export const BUCKET_LABELS = {
  verified: "Verified",
  corroborated: "Corroborated (quoted sentence)",
  changed: "Changed or outdated",
  broken: "Broken",
  unverified: "Unverified",
};

const clip = (text, length) => {
  const value = collapse(String(text ?? ""));
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
};

// ---------------------------------------------------------------- sources

// Merge what the evidence refresh and the link checker saw for one URL.
export function sourceState(url, { rowFor, linkFor }) {
  const row = rowFor(url);
  const link = linkFor(url);
  if (row && row.outcome !== "failed") return { state: "observed", row, link };
  const error = row?.error ?? link?.issues?.at(0)?.detail ?? "not checked";
  const http = /^Source HTTP (\d{3})/.exec(row?.error || "");
  if (http && ["404", "410"].includes(http[1])) {
    return { state: "broken", detail: row.error };
  }
  if (link?.outcome === "broken") {
    return { state: "broken", detail: link.issues[0].detail };
  }
  if (link?.outcome === "moved") {
    return { state: "moved", detail: link.issues.at(-1).detail, link };
  }
  if (link?.outcome === "ok" || link?.outcome === "title-drift") {
    return { state: "parse-failed", detail: error };
  }
  return { state: "unreachable", detail: error };
}

// ------------------------------------------------------------------ items

const verdictSources = verdict => [
  { url: verdict.url, evidence: verdict.quote },
];

export function categorizeItem(product, ctx) {
  const { reviews, roadmapItems, analyses, statusMap, llm } = ctx;
  const claim = product.status;
  const base = {
    id: product.id,
    name: product.name,
    layer: product.layer,
    label: claim,
  };
  const done = (category, rest) => ({ ...base, category, ...rest });

  const item = roadmapItems[product.id];
  if (item?.statusRecord) {
    const analysis = analyses.get(item.statusRecord);
    const url = `https://www.microsoft.com/microsoft-365/roadmap?id=${item.statusRecord}`;
    if (analysis?.observed) {
      const expected = statusMap[analysis.observed.status];
      const evidence = `Roadmap ${item.statusRecord} status: ${analysis.observed.status}; modified ${analysis.observed.modified}`;
      if (expected === claim) {
        return done("verified", {
          method: "deterministic",
          reasonCode: "roadmap-status-match",
          reason: `The chart label matches the official roadmap record ${item.statusRecord}.`,
          sources: [{ url, evidence }],
        });
      }
      return done("changed", {
        method: "deterministic",
        severity: "high",
        reasonCode: "roadmap-status-differs",
        reason: `The roadmap now reports ${analysis.observed.status}; the chart shows ${claim}.`,
        proposal: `Set the chart label to ${expected}.`,
        sources: [{ url, evidence }],
      });
    }
    if (analysis?.outcome === "unmapped-status") {
      return done("changed", {
        method: "deterministic",
        severity: "high",
        reasonCode: "roadmap-status-unmapped",
        reason: `Roadmap record ${item.statusRecord} now has status ${analysis.diffs[0].to}, which the page does not map to a label.`,
        sources: [{ url, evidence: `status: ${analysis.diffs[0].to}` }],
      });
    }
    if (analysis?.outcome === "missing") {
      return done("broken", {
        method: "deterministic",
        severity: "high",
        reasonCode: "roadmap-record-missing",
        reason: `Roadmap record ${item.statusRecord} is no longer returned by the official feed.`,
        sources: [{ url, evidence: analysis.error }],
      });
    }
    return done("unverified", {
      reasonCode: "source-unreachable",
      reason: `Roadmap record ${item.statusRecord} could not be read this run.`,
      sources: [{ url, evidence: analysis?.error ?? "not checked" }],
    });
  }

  if (claim === "nostatus") {
    return done("unverified", {
      reasonCode: "no-lifecycle-claim",
      reason:
        "The chart shows Status not stated, so there is no lifecycle claim to confirm.",
      sources: [],
    });
  }

  const review = reviews[product.id];
  if (review?.verdict === "verified") {
    const url = review.url;
    const state = sourceState(url, ctx);
    if (state.state === "broken") {
      return done("broken", {
        method: "deterministic",
        severity: "high",
        reasonCode: "source-broken",
        reason:
          "The official source that supports this label no longer resolves.",
        sources: [{ url, evidence: state.detail }],
      });
    }
    if (state.state === "moved") {
      return done("changed", {
        method: "deterministic",
        severity: "medium",
        reasonCode: "source-moved",
        reason: "The official source that supports this label has moved.",
        proposal:
          "Point the review source at its permanent destination (see evidence).",
        sources: [{ url, evidence: state.detail }],
      });
    }
    if (state.state !== "observed") {
      return done("unverified", {
        reasonCode: "source-unreachable",
        reason: "The supporting source could not be read this run.",
        sources: [{ url, evidence: state.detail }],
      });
    }
    const { row } = state;
    if (row.kind === "azure") {
      const mapped = AZURE_STATUS[row.observed.status];
      // Only an exact match verifies; any other status is a change to review.
      if (mapped !== review.status) {
        return done("changed", {
          method: "deterministic",
          severity: "high",
          reasonCode: "azure-status-differs",
          reason: `Azure Updates now reports ${row.observed.status}; the chart shows ${claim}.`,
          sources: [
            {
              url,
              evidence: `Azure update ${row.id} status: ${row.observed.status}; modified ${row.observed.modified}`,
            },
          ],
        });
      }
      return done("verified", {
        method: "deterministic",
        reasonCode: "azure-status-match",
        reason: "The Azure Updates record still reports the same lifecycle.",
        sources: [
          {
            url,
            evidence: `status: ${row.observed.status}; modified ${row.observed.modified}`,
          },
        ],
      });
    }
    const observed = row.observed;
    const wording =
      review.status === "ga"
        ? observed.availabilityExcerpts
        : review.status === "preview"
          ? observed.previewExcerpts
          : [1];
    if (!wording.length) {
      return done("changed", {
        method: "deterministic",
        severity: "medium",
        reasonCode: "source-wording-gone",
        reason: `The supporting page no longer contains ${review.status === "ga" ? "generally available" : "preview"} wording.`,
        sources: [{ url, evidence: "No matching sentence found on the page." }],
      });
    }
    if (row.changes.length) {
      return done("changed", {
        method: "deterministic",
        severity: "medium",
        reasonCode: "source-updated",
        reason:
          "The supporting page was updated after this label was last adjudicated.",
        proposal:
          "Re-read the page for this exact product and update the review decision and date.",
        sources: [
          {
            url,
            evidence: `Page updated ${observed.modified}; adjudicated ${review.checked}${review.modified ? ` against a page updated ${review.modified}` : ""}.`,
          },
        ],
      });
    }
    if (row.outcome !== "observed-not-reverified") {
      return done("changed", {
        method: "deterministic",
        severity: "low",
        reasonCode: "source-body-changed",
        reason:
          "The supporting page's content differs from the stored baseline, and it publishes no updated date to compare.",
        proposal:
          "Skim the page for lifecycle changes; refresh the baseline fingerprint after review.",
        sources: [
          {
            url,
            evidence:
              "Content fingerprint differs from scripts/fixtures/copilot-lifecycle-sources.json.",
          },
        ],
      });
    }
    return done("verified", {
      method: "deterministic",
      reasonCode: "source-unchanged",
      reason:
        "The adjudicated source resolves, still carries the lifecycle wording, and matches the stored baseline.",
      sources: [
        {
          url,
          evidence: `${wording.length} matching sentence(s) on the page.`,
        },
      ],
    });
  }

  if (review) {
    return done("unverified", {
      reasonCode: "scoped-evidence-only",
      reason: `A prior review recorded this entry as ${review.verdict}: ${clip(review.scope, 220)}`,
      sources: [
        {
          url: review.url,
          evidence: "Review scope recorded in releases.js or preview-audit.js.",
        },
      ],
    });
  }

  if (item) {
    return done("unverified", {
      reasonCode: "scoped-evidence-only",
      reason: `The roadmap records mapped here are feature-scoped: ${clip(item.note, 220)}`,
      sources: [],
    });
  }

  const verdict = llm.verdicts.get(product.id);
  if (verdict?.verdict === "supports") {
    const method = verdict.method ?? "llm-grounded";
    return done("corroborated", {
      method,
      reasonCode: method === "text-match" ? "text-supports" : "llm-supports",
      reason:
        method === "text-match"
          ? "The product's own documentation page has a sentence naming it and stating this lifecycle (quote matched on the page)."
          : "The linked documentation page contains a sentence that states this lifecycle (judgment step; quote verified verbatim).",
      sources: verdictSources(verdict),
    });
  }
  if (verdict?.verdict === "contradicts") {
    return done("changed", {
      method: "llm-grounded",
      severity: "medium",
      reasonCode: "llm-contradicts",
      reason:
        "The linked documentation page contains a sentence that appears to state a different lifecycle (judgment step; quote verified verbatim). Confirm it applies to this exact product before changing the chart.",
      sources: verdictSources(verdict),
    });
  }
  return done("unverified", {
    reasonCode: "no-exact-source",
    reason: llm.enabled
      ? "No exact official lifecycle source is mapped for this entry, and its documentation page does not state its lifecycle in the excerpts checked."
      : "No exact official lifecycle source is mapped for this entry, no sentence on its documentation page names it with this lifecycle, and the judgment step did not run.",
    sources: [],
  });
}

export function categorizeItems(products, ctx) {
  return products.map(product => categorizeItem(product, ctx));
}

// --------------------------------------------------------------- findings

export const finding = fields => ({
  method: "deterministic",
  sources: [],
  ...fields,
});

export function itemFindings(items) {
  const toFinding = item =>
    finding({
      key: `item:${item.id}:${item.reasonCode}`,
      check: "lifecycle",
      category: item.category,
      severity: item.severity,
      subject: item.id,
      title: `${item.name}: ${item.reason}`,
      method: item.method,
      proposal: item.proposal,
      sources: item.sources,
    });
  const flagged = items.filter(item =>
    ["changed", "broken"].includes(item.category)
  );
  // A changed fingerprint with no date to compare is the weakest signal and the
  // most frequent. One grouped finding keeps it visible without burying the rest.
  const drifted = flagged.filter(i => i.reasonCode === "source-body-changed");
  const findings = flagged
    .filter(item => item.reasonCode !== "source-body-changed")
    .map(toFinding);
  if (drifted.length) {
    findings.push(
      finding({
        key: "baseline-drift",
        check: "lifecycle",
        category: "changed",
        severity: "low",
        subject: "source baselines",
        title: `${drifted.length} supporting source(s) changed since the stored baseline and publish no updated date.`,
        proposal:
          "Skim each page for lifecycle changes, then refresh its fingerprint in scripts/fixtures/copilot-lifecycle-sources.json.",
        group: drifted.map(item => ({
          name: item.name,
          url: item.sources[0].url,
        })),
        sources: [
          {
            url: null,
            evidence: "Content fingerprints differ from the stored baseline.",
          },
        ],
      })
    );
  }
  return findings;
}

const LINK_FINDINGS = {
  broken: ["broken", "high", "The link no longer resolves."],
  "fragment-missing": [
    "changed",
    "medium",
    "The link's section anchor is gone.",
  ],
  moved: ["changed", "low", "The link redirects permanently."],
  "title-drift": [
    "changed",
    "low",
    "The link may now land on different content.",
  ],
  insecure: ["changed", "low", "The link uses HTTP."],
};

export function linkFindings(results, owners) {
  const findings = [];
  for (const result of results) {
    for (const issue of result.issues) {
      const mapped = LINK_FINDINGS[issue.code];
      if (!mapped) continue;
      const [category, severity, summary] = mapped;
      findings.push(
        finding({
          key: `link:${issue.code}:${result.url}`,
          check: "link",
          category,
          severity,
          subject: result.url,
          title: summary,
          proposal:
            issue.code === "moved"
              ? "Replace the link with its permanent destination (see evidence)."
              : undefined,
          referencedBy: [...(owners.get(result.url) ?? [])].slice(0, 4),
          sources: [{ url: result.url, evidence: issue.detail }],
        })
      );
    }
  }
  return findings;
}

const DIFF_LABELS = {
  status: "status",
  preview: "Preview target",
  ga: "general availability target",
  modified: "record modified date",
  clouds: "clouds",
  platforms: "platforms",
  title: "title",
};

export function roadmapFindings(analyses) {
  const findings = [];
  for (const analysis of analyses) {
    const url = `https://www.microsoft.com/microsoft-365/roadmap?id=${analysis.id}`;
    if (analysis.outcome === "changed") {
      const evidence = analysis.diffs
        .map(
          diff =>
            `${DIFF_LABELS[diff.field]}: ${diff.from ?? "none"} -> ${diff.to ?? "none"}`
        )
        .join("; ");
      findings.push(
        finding({
          key: `roadmap:${analysis.id}`,
          check: "roadmap",
          category: "changed",
          severity: analysis.severity,
          subject: `roadmap ${analysis.id}`,
          title: `Roadmap record ${analysis.id} (${analysis.title}) differs from the official feed.`,
          proposal: analysis.diffs.every(d => d.informational)
            ? "Review the new title wording."
            : "Update the record fields and re-read the scoped note for the affected entries.",
          affects: analysis.products,
          sources: [{ url, evidence }],
        })
      );
    } else if (analysis.outcome === "unmapped-status") {
      findings.push(
        finding({
          key: `roadmap:${analysis.id}`,
          check: "roadmap",
          category: "changed",
          severity: "high",
          subject: `roadmap ${analysis.id}`,
          title: `Roadmap record ${analysis.id} (${analysis.title}) reports a status the page does not map.`,
          affects: analysis.products,
          sources: [{ url, evidence: `status: ${analysis.diffs[0].to}` }],
        })
      );
    } else if (analysis.outcome === "missing") {
      findings.push(
        finding({
          key: `roadmap:${analysis.id}`,
          check: "roadmap",
          category: "broken",
          severity: "high",
          subject: `roadmap ${analysis.id}`,
          title: `Roadmap record ${analysis.id} (${analysis.title}) is no longer in the official feed.`,
          affects: analysis.products,
          sources: [{ url, evidence: analysis.error }],
        })
      );
    }
  }
  return findings;
}

export function nameFindings(raw) {
  return raw.map(entry =>
    finding({
      key: `name:${entry.kind}:${entry.path}:${entry.found}`,
      check: "name",
      category: "changed",
      severity: entry.kind === "outdated-name" ? "medium" : "low",
      subject: entry.path,
      title:
        entry.kind === "outdated-name"
          ? `Outdated product name "${entry.found}"; the current name is "${entry.expected}".`
          : `Capitalization: "${entry.found}" should be "${entry.expected}".`,
      proposal: `Use "${entry.expected}".`,
      sources: [{ url: null, evidence: entry.context }],
    })
  );
}

// ----------------------------------------------------------------- report

const countBy = (values, keyOf) => {
  const counts = {};
  for (const value of values) {
    const key = keyOf(value);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
};

export const isActionable = f =>
  ["changed", "broken"].includes(f.category) &&
  SEVERITY_RANK[f.severity] >= SEVERITY_RANK.medium;

export function buildReport({
  generatedAt,
  commit = null,
  runUrl = null,
  items,
  linkResults,
  linkStats,
  findings,
  lifecycle,
  tests,
  llm,
  upstream,
  patch,
  evidenceAge,
  caveats = [],
}) {
  const ordered = findings.toSorted(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      a.key.localeCompare(b.key)
  );
  const byCategory = countBy(items, item => item.category);
  return {
    page: "/copilot-agentic-platform/",
    generatedAt,
    commit,
    runUrl,
    summary: {
      items: {
        total: items.length,
        ...Object.fromEntries(CATEGORIES.map(c => [c, byCategory[c] || 0])),
      },
      unverifiedReasons: countBy(
        items.filter(item => item.category === "unverified"),
        item => item.reasonCode
      ),
      links: linkStats,
      findings: countBy(ordered, f => f.severity),
      actionable: ordered.filter(isActionable).length,
    },
    findings: ordered,
    items,
    links: linkResults
      .filter(result => result.outcome !== "ok")
      .map(({ evidence, ...rest }) => rest),
    lifecycle: {
      coverage: lifecycle.coverage,
      rawPreviewBadges: lifecycle.rawPreviewBadges,
      dispositions: lifecycle.dispositions,
      issues: lifecycle.issues,
      unaccounted: lifecycle.unaccounted,
    },
    tests,
    llm,
    upstream,
    patch,
    evidenceAge,
    caveats,
  };
}

// ---------------------------------------------------------------- render

const pipes = value => value.replaceAll("|", "\\|");

// Plain-text sink for table cells and list items. Characters that start
// markdown, mentions, issue references, or autolinks are neutralized, so a value
// that was not written by us cannot render as a link or notify anyone.
const MARKDOWN_SPECIALS = /[\\`*_\[\]()#@&<>|~]/g;
const cell = value =>
  collapse(String(value ?? ""))
    .replace(
      MARKDOWN_SPECIALS,
      char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char] ?? `\\${char}`
    )
    .replaceAll("://", ":&#47;&#47;");

// Inline HTML sink (inside <summary>): only the HTML specials need escaping.
const htmlText = value =>
  collapse(String(value ?? ""))
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

// Untrusted text (page excerpts, feed titles) always goes inside a code span so
// it cannot create mentions, issue links, or markup.
const code = (value, length = 240) => {
  const text = clip(value, length).replaceAll("`", "'");
  return text ? `\`${pipes(text)}\`` : "";
};

const link = (url, label = "source") => {
  if (!url || !/^https:\/\//.test(url)) return "";
  const safe = url.replace(
    /[()\[\]<>`\s]/g,
    char => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`
  );
  return `[${label}](${safe})`;
};

const evidenceCell = sources =>
  sources
    .slice(0, 2)
    .map(source =>
      [code(source.evidence), link(source.url)].filter(Boolean).join(" ")
    )
    .join("<br>");

export function renderTable(findings, limit) {
  const shown = findings.slice(0, limit);
  const rows = shown.map(f =>
    [
      f.severity,
      f.check + (f.method === "llm-grounded" ? " (judgment)" : ""),
      cell(f.title),
      cell(f.proposal ?? ""),
      f.group ? "Listed below." : evidenceCell(f.sources),
    ].join(" | ")
  );
  const lines = [
    "| Severity | Check | Finding | Proposed correction | Evidence |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(row => `| ${row} |`),
  ];
  for (const f of shown.filter(item => item.group)) {
    lines.push(
      "",
      `<details><summary>${htmlText(f.subject)}: ${f.group.length}</summary>`,
      "",
      ...f.group.map(g => `- ${code(g.name, 120)} ${link(g.url)}`),
      "",
      "</details>"
    );
  }
  if (findings.length > limit) {
    lines.push(
      "",
      `_${findings.length - limit} more in the full report artifact._`
    );
  }
  return lines.join("\n");
}

const LIMITATIONS = [
  "Automation compares the page with official sources and reports differences. It cannot prove that every statement is accurate or complete.",
  "Entries without an exact official lifecycle source are listed as **Unverified** rather than passed.",
  "**Verified** means a deterministic check against an official source succeeded. **Corroborated** means a quoted sentence on the product's documentation page supports the label: either a sentence naming the product (text match) or one the judgment step selected. Every quote was matched word for word on the page.",
  "Open each cited source before changing the page. Quoted evidence comes from those pages.",
];

function renderSummary(report) {
  const s = report.summary;
  const byMethod = report.items.filter(i => i.category === "corroborated");
  const text = byMethod.filter(i => i.method === "text-match").length;
  const lines = [
    "| Chart items | Count |",
    "| --- | ---: |",
    ...CATEGORIES.map(c => `| ${BUCKET_LABELS[c]} | ${s.items[c]} |`),
    `| **Total** | **${s.items.total}** |`,
    "",
    `Corroborated entries: ${text} by text match, ${byMethod.length - text} by the judgment step.`,
    "",
    `Links checked: ${s.links.checked} (OK ${s.links.ok}, moved ${s.links.moved}, broken ${s.links.broken}, anchor missing ${s.links.fragmentMissing}, title differs ${s.links.titleDrift}, unreachable ${s.links.unreachable}); ${s.links.viaRefresh} sources and ${s.links.roadmapRecords} roadmap records were read through the evidence refresh; ${s.links.skipped} URLs are not external links.`,
  ];
  const t = report.tests;
  lines.push(
    "",
    `Existing release and roadmap data tests: ${t.ran ? (t.passed ? "passed" : "**FAILED**") : "not run"}.`
  );
  const l = report.llm;
  lines.push(
    l.enabled
      ? `Judgment step: ${l.stats.requested} requested, ${l.stats.supports} supported, ${l.stats.contradicts} contradicted, ${l.stats.noEvidence} without evidence (${l.stats.rejected} replies rejected because the quote could not be matched on the page, ${l.stats.failures} failed).`
      : `Judgment step: not run (${l.reason}).`
  );
  return lines.join("\n");
}

function renderUnverified(report) {
  const groups = new Map();
  for (const item of report.items.filter(i => i.category === "unverified")) {
    if (!groups.has(item.reasonCode)) groups.set(item.reasonCode, []);
    groups.get(item.reasonCode).push(item);
  }
  if (!groups.size) return "";
  const titles = {
    "no-lifecycle-claim": "No lifecycle claim shown (Status not stated)",
    "scoped-evidence-only": "Only feature-scoped or mixed evidence exists",
    "no-exact-source": "No exact official lifecycle source is mapped",
    "source-unreachable": "The source could not be read this run",
  };
  const lines = ["### Unverified items", ""];
  for (const [reasonCode, members] of groups) {
    lines.push(
      `<details><summary>${htmlText(titles[reasonCode] ?? reasonCode)}: ${members.length}</summary>`,
      "",
      members
        .map(m => `\`${pipes(collapse(m.name)).replaceAll("`", "'")}\``)
        .join(", "),
      "",
      "</details>",
      ""
    );
  }
  return lines.join("\n");
}

function renderUpstream(report) {
  const u = report.upstream;
  if (!u) return "";
  const lines = ["### Newer upstream activity (candidates to review)", ""];
  if (u.errors.length) {
    lines.push(
      ...u.errors.map(error => `- Scan unavailable: ${code(error)}`),
      ""
    );
  }
  if (u.changelog.length) {
    lines.push(
      "GitHub changelog entries about Copilot published after the last review:",
      ""
    );
    lines.push(
      ...u.changelog.map(
        e => `- ${e.published} ${code(e.title, 160)} ${link(e.url)}`
      ),
      ""
    );
  }
  if (u.roadmap.length) {
    lines.push(
      "Microsoft 365 Roadmap records about Copilot modified after the last review and not tracked on the page:",
      ""
    );
    lines.push(
      ...u.roadmap.map(
        r =>
          `- ${r.modified} ${code(r.title, 160)} (${code(r.status, 40)}) ${link(r.url)}`
      ),
      ""
    );
  }
  if (!u.errors.length && !u.changelog.length && !u.roadmap.length) {
    lines.push("None found.", "");
  }
  return lines.join("\n");
}

function renderPatch(report) {
  const p = report.patch;
  if (!p) return "";
  const lines = ["### Proposed corrections", ""];
  if (p.rejected) {
    lines.push(
      `A mechanical fix was generated but **not proposed**: ${code(p.rejected, 400)}`,
      ""
    );
  } else if (p.applied.length) {
    lines.push(
      "Mechanical corrections copied from the official feeds (the patch changes data only; the scoped notes are for you to reread):",
      "",
      ...p.applied.map(
        a =>
          `- ${a.target}: ${code(
            Object.entries(a.fields)
              .map(([k, v]) => `${k}=${v ?? "none"}`)
              .join(", "),
            300
          )}`
      ),
      ""
    );
    if (p.testsPassed === false) {
      lines.push(
        "**Existing tests fail with this patch applied.** They assert the previous snapshot values, so update the assertions when you review:",
        "",
        ...(p.failingTests?.length
          ? p.failingTests.map(name => `- ${code(name, 200)}`)
          : ["- (test names unavailable; see the workflow log)"]),
        ""
      );
    }
  } else {
    lines.push("No mechanical corrections were derived this run.", "");
  }
  if (p.skipped.length) {
    lines.push(
      "Not applied:",
      "",
      ...p.skipped.map(s => `- ${cell(s.target)}: ${cell(s.reason)}`),
      ""
    );
  }
  if (p.reviewNotes?.length) {
    lines.push(
      "Re-read these scoped notes; they describe the previous status:",
      "",
      ...p.reviewNotes.map(n => `- \`${n.id}\`: ${code(n.note, 220)}`),
      ""
    );
  }
  return lines.join("\n");
}

export function renderMarkdown(
  report,
  { maxRows = 60, maxChars = 900000 } = {}
) {
  const actionable = report.findings.filter(isActionable);
  const lower = report.findings.filter(f => !isActionable(f));
  const lines = [
    "## Copilot platform chart: weekly accuracy verification",
    "",
    `Page: \`${report.page}\` · Run: ${report.generatedAt}${report.commit ? ` · Commit: \`${report.commit.slice(0, 7)}\`` : ""}${report.runUrl ? ` · ${link(report.runUrl, "workflow run")}` : ""}`,
    "",
    actionable.length
      ? `**${actionable.length} finding(s) need attention.**`
      : "**No findings at medium or high severity.**",
    "",
    renderSummary(report),
    "",
    ...(actionable.length
      ? ["### Needs attention", "", renderTable(actionable, maxRows), ""]
      : []),
    renderPatch(report),
    ...(lower.length
      ? [
          "### Lower-priority findings",
          "",
          renderTable(lower, Math.max(15, Math.floor(maxRows / 2))),
          "",
        ]
      : []),
    renderUpstream(report),
    renderUnverified(report),
    "### What this report can and cannot show",
    "",
    ...LIMITATIONS.map(text => `- ${text}`),
    ...(report.caveats.length
      ? ["", ...report.caveats.map(text => `- ${text}`)]
      : []),
  ];
  const text = lines.join("\n");
  return text.length > maxChars
    ? `${text.slice(0, maxChars - 200)}\n\n_Truncated; see the full report artifact._\n`
    : text;
}

// GitHub rejects PR and issue bodies above 65,536 characters.
export function renderTrackerBody(report, { kind, maxChars = 60000 }) {
  const p = report.patch;
  const testsNote =
    p?.testsPassed === false
      ? "`npm run test:copilot-releases` and `npm run test:roadmap` were run against the patch and some assertions fail because they pin the previous values (listed below); update them as part of your review."
      : "`npm run test:copilot-releases` and `npm run test:roadmap` passed with the patch applied to a clean copy of the repository.";
  const intro =
    kind === "pr"
      ? [
          "This pull request is created and updated by the weekly `Verify Copilot platform chart` workflow. It is a draft: **review every change against the cited source before merging.** It never merges itself.",
          "",
          `${testsNote} Checks do not start automatically on a pull request opened with the workflow token; close and reopen this pull request to run them. The record \`checked\` dates are left unchanged on purpose: update them after you have reread the scoped notes.`,
        ].join("\n")
      : "This issue is created and updated by the weekly `Verify Copilot platform chart` workflow. Corrections that could not be proposed as a pull request are listed below.";
  const body = [
    intro,
    "",
    renderMarkdown(report, { maxRows: 40, maxChars: maxChars - 1200 }),
    "",
    "<!-- copilot-platform-accuracy -->",
  ].join("\n");
  return body.length > maxChars
    ? `${body.slice(0, maxChars - 120)}\n\n_Truncated; see the workflow artifact._\n<!-- copilot-platform-accuracy -->`
    : body;
}
