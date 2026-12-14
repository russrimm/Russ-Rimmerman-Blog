// Compares the roadmap records embedded in the page with the official
// Microsoft 365 Roadmap feed, and builds the narrow set of corrections that can
// be derived mechanically from that feed.
//
// Mechanical means: the feed value replaces the embedded value, field for
// field, and nothing is inferred. Wording that explains a record (the scoped
// `note` text) is never rewritten here; a person reviews it.

const normalizeTitle = value =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// The feed reports "Worldwide (Standard Multi-Tenant)"; the page shows
// "Worldwide".
export const shortenClouds = clouds =>
  clouds.map(cloud => cloud.replace(/\s*\([^)]*\)/g, "").trim()).join(", ");

export const feedMonth = value => value || null;

export function diffRoadmapRecord(embedded, observed) {
  const diffs = [];
  const compare = (field, from, to, extra = {}) => {
    if ((from ?? null) !== (to ?? null))
      diffs.push({ field, from, to, ...extra });
  };
  compare("status", embedded.status, observed.status);
  compare("preview", embedded.preview, feedMonth(observed.preview));
  compare("ga", embedded.ga, feedMonth(observed.ga));
  compare("modified", embedded.modified, observed.modified.slice(0, 10));
  compare("clouds", embedded.clouds, shortenClouds(observed.clouds));
  compare("platforms", embedded.platforms, observed.platforms.join(", "));
  // Titles are curated (the feed prefixes the product group), so a title is
  // only reported when the curated wording is no longer contained in the feed's.
  if (
    !normalizeTitle(observed.title).includes(normalizeTitle(embedded.title))
  ) {
    diffs.push({
      field: "title",
      from: embedded.title,
      to: observed.title,
      informational: true,
    });
  }
  return diffs;
}

const severityFor = diffs => {
  const fields = diffs.map(diff => diff.field);
  if (fields.includes("status")) return "high";
  if (fields.includes("preview") || fields.includes("ga")) return "medium";
  return "low";
};

const UNKNOWN_STATUS = /^Unknown roadmap status: (.+)$/;
const NO_MATCH = /expected exactly one matching record/;

// Turns refresh rows for tracked roadmap records into one analysis per record,
// plus the corrections that follow from them.
export function analyzeRoadmap({ records, items, rows, statusMap, products }) {
  const analyses = [];
  const recordFixes = [];
  const catalogFixes = [];
  const byId = new Map(
    rows.filter(r => r.kind === "roadmap").map(r => [r.id, r])
  );
  for (const [id, embedded] of Object.entries(records)) {
    const row = byId.get(id);
    const affected = Object.entries(items)
      .filter(([, item]) => item.records.includes(id))
      .map(([product]) => product);
    const base = {
      id,
      title: embedded.title,
      feedUrl: row?.url ?? null,
      products: affected,
    };
    if (!row) {
      analyses.push({ ...base, outcome: "unchecked", diffs: [] });
      continue;
    }
    if (row.outcome === "failed") {
      const unknown = UNKNOWN_STATUS.exec(row.error || "");
      if (unknown) {
        analyses.push({
          ...base,
          outcome: "unmapped-status",
          diffs: [
            {
              field: "status",
              from: embedded.status,
              // The value comes from the feed; echo it only if it looks like a status.
              to: /^[A-Za-z ]{1,30}$/.test(unknown[1])
                ? unknown[1]
                : "an unrecognized value",
            },
          ],
          severity: "high",
        });
      } else if (NO_MATCH.test(row.error || "")) {
        analyses.push({
          ...base,
          outcome: "missing",
          diffs: [],
          error: row.error,
        });
      } else {
        analyses.push({
          ...base,
          outcome: "unreadable",
          diffs: [],
          error: row.error,
        });
      }
      continue;
    }
    const diffs = diffRoadmapRecord(embedded, row.observed);
    const mechanical = diffs.filter(diff => !diff.informational);
    analyses.push({
      ...base,
      outcome: diffs.length ? "changed" : "unchanged",
      diffs,
      severity: diffs.length ? severityFor(diffs) : null,
      observed: row.observed,
    });
    if (!mechanical.length) continue;
    recordFixes.push({
      id,
      fields: Object.fromEntries(mechanical.map(diff => [diff.field, diff.to])),
    });
    const mapped = statusMap[row.observed.status];
    for (const [product, item] of Object.entries(items)) {
      if (item.statusRecord !== id || !mapped) continue;
      const current = products.get(product)?.status;
      if (current && current !== mapped) {
        catalogFixes.push({
          id: product,
          from: current,
          to: mapped,
          record: id,
        });
      }
    }
  }
  return { analyses, recordFixes, catalogFixes };
}

const quote = value => JSON.stringify(value);

const lineFor = key => new RegExp(`\\n      ${key}:\\s*"(?:[^"\\\\]|\\\\.)*",`);

// A milestone that did not exist before goes after the nearest earlier field,
// which keeps the file's existing key order.
const INSERT_AFTER = { preview: ["status"], ga: ["preview", "status"] };

function patchRecordBlock(source, id, fields) {
  const header = `\n    ${id}: {\n`;
  const start = source.indexOf(header);
  if (start === -1) return null;
  const end = source.indexOf("\n    },", start);
  if (end === -1) return null;
  // The leading newline lets every field line be matched the same way.
  let body = `\n${source.slice(start + header.length, end)}`;
  for (const [field, value] of Object.entries(fields)) {
    const line = lineFor(field);
    const missing = value === null || value === undefined;
    if (line.test(body)) {
      body = body.replace(line, () =>
        missing ? "" : `\n      ${field}: ${quote(value)},`
      );
    } else if (!missing) {
      const anchor = (INSERT_AFTER[field] || [])
        .map(key => body.match(lineFor(key)))
        .find(Boolean);
      if (!anchor) return null;
      const at = anchor.index + anchor[0].length;
      body = `${body.slice(0, at)}\n      ${field}: ${quote(value)},${body.slice(at)}`;
    }
  }
  return (
    source.slice(0, start + header.length) + body.slice(1) + source.slice(end)
  );
}

const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Returns patched file contents for roadmap.js and index.html. A correction
// that cannot be applied exactly once is skipped and reported, never forced.
export function buildRoadmapPatch({
  roadmapSource,
  indexSource,
  recordFixes,
  catalogFixes,
}) {
  // Work on LF text so the matching is the same on every checkout, then
  // restore the file's own line endings.
  const eol = roadmapSource.includes("\r\n") ? "\r\n" : "\n";
  let roadmap = roadmapSource.replaceAll("\r\n", "\n");
  let index = indexSource;
  const applied = [];
  const skipped = [];
  for (const fix of recordFixes) {
    const next = patchRecordBlock(roadmap, fix.id, fix.fields);
    if (next === null) {
      skipped.push({
        target: `roadmap record ${fix.id}`,
        reason: "record block not found in the expected format",
      });
    } else {
      roadmap = next;
      applied.push({ target: `roadmap record ${fix.id}`, fields: fix.fields });
    }
  }
  for (const fix of catalogFixes) {
    const pattern = new RegExp(
      `("id":"${escapeRe(fix.id)}","name":"(?:[^"\\\\]|\\\\.)*","status":")${escapeRe(fix.from)}(")`,
      "g"
    );
    const matches = index.match(pattern) || [];
    if (matches.length !== 1) {
      skipped.push({
        target: `catalog status of ${fix.id}`,
        reason: `expected exactly one catalog entry, found ${matches.length}`,
      });
      continue;
    }
    index = index.replace(
      pattern,
      (_, before, after) => `${before}${fix.to}${after}`
    );
    applied.push({
      target: `catalog status of ${fix.id}`,
      fields: { status: `${fix.from} -> ${fix.to}` },
    });
  }
  return {
    roadmap: eol === "\n" ? roadmap : roadmap.replaceAll("\n", eol),
    index,
    applied,
    skipped,
  };
}
