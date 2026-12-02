import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  applyReleaseReviews,
  formatReleaseDate,
  releaseReviews,
  releaseSources,
  safeReleaseUrl,
} from "../public/copilot-agentic-platform/releases.js";
import {
  enrichmentCorrections,
  featureRoadmapLinks,
} from "../public/copilot-agentic-platform/preview-audit.js";
import {
  roadmap,
  roadmapStatus,
  roadmapUrl,
  formatRoadmapMonth,
} from "../public/copilot-agentic-platform/roadmap.js";

export const fingerprint = text =>
  createHash("sha256").update(text).digest("hex");

export async function readPlatform() {
  const html = await readFile(
    new URL("../public/copilot-agentic-platform/index.html", import.meta.url),
    "utf8"
  );
  const data = {};
  for (const id of ["catalog-data", "enrichment-data"]) {
    const match = html.match(new RegExp(`id="${id}">([\\s\\S]*?)<\\/script>`));
    if (!match) throw new Error(`Missing ${id}`);
    data[id] = JSON.parse(match[1]);
  }
  return {
    html,
    catalog: data["catalog-data"],
    enrichment: data["enrichment-data"].items,
  };
}

export function inventoryPreviewLabels(catalog, enrichment) {
  const labels = [];
  function walk(value, path, owner, kind) {
    if (typeof value === "string" && /\bpreview\b/i.test(value)) {
      labels.push({
        path,
        owner,
        kind,
        text: value,
        fingerprint: fingerprint(value),
      });
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        walk(child, `${path}.${key}`, owner, kind);
      }
    }
  }
  for (const layer of catalog.layers) {
    for (const family of layer.families) {
      for (const product of family.products) {
        walk(product, `catalog.${product.id}`, product.id, "badge");
      }
    }
  }
  for (const [id, item] of Object.entries(enrichment)) {
    walk(item, `enrichment.${id}`, id, "documentation");
  }
  for (const [id, item] of Object.entries(enrichmentCorrections)) {
    walk(item, `corrections.${id}`, id, "correction");
  }
  for (const [id, review] of Object.entries(releaseReviews)) {
    walk(review, `reviews.${id}`, id, "review");
  }
  for (const [id, item] of Object.entries(roadmap.items)) {
    walk(item, `roadmap.items.${id}`, id, "roadmap-context");
  }
  for (const [id, record] of Object.entries(roadmap.records)) {
    if (record.preview)
      labels.push({
        path: `roadmap.records.${id}.preview`,
        owner: id,
        kind: "forecast",
        text: record.preview,
        fingerprint: fingerprint(record.preview),
      });
    walk(record.title, `roadmap.records.${id}.title`, id, "forecast");
  }
  // These are explanatory vocabulary, not product availability assertions.
  walk(catalog.statuses, "catalog.statuses", "legend", "vocabulary");
  walk(releaseSources, "releaseSources", "source-navigation", "vocabulary");
  return labels.toSorted((a, b) => a.path.localeCompare(b.path));
}

export function lifecycleReport(catalog, enrichment, now = new Date()) {
  const original = new Map(
    catalog.layers.flatMap(l =>
      l.families.flatMap(f => f.products.map(p => [p.id, p.status]))
    )
  );
  const displayed = structuredClone(catalog);
  applyReleaseReviews(displayed);
  const products = new Map(
    displayed.layers.flatMap(l =>
      l.families.flatMap(f => f.products.map(p => [p.id, p]))
    )
  );
  const labels = inventoryPreviewLabels(catalog, enrichment).map(label => {
    const review = releaseReviews[label.owner];
    const mapped = roadmap.items[label.owner];
    const disposition =
      label.kind === "vocabulary"
        ? "not-a-lifecycle-claim"
        : label.kind === "forecast"
          ? "forecast-not-availability"
          : review?.verdict ||
            (mapped ? "scoped-roadmap-context" : "unaccounted");
    return {
      ...label,
      disposition,
      catalogStatus: original.get(label.owner),
      displayedStatus: products.get(label.owner)?.status,
      checked:
        review?.checked ||
        (mapped || label.kind === "forecast" ? roadmap.checked : null),
      reason:
        review?.scope ||
        mapped?.note ||
        (label.kind === "forecast"
          ? "Preview timing is a target month, not proof of rollout."
          : label.kind === "vocabulary"
            ? "Legend or source-navigation wording, not a feature designation."
            : "No scoped review exists."),
      sources: review
        ? [review.url, ...(review.also || []).map(s => s.url)]
        : mapped
          ? mapped.records.map(roadmapUrl)
          : label.kind === "forecast"
            ? [roadmapUrl(label.owner)]
            : [],
    };
  });
  const issues = [];
  const roadmapAge =
    (now - new Date(`${roadmap.checked}T00:00:00Z`)) / 86400000;
  if (!Number.isFinite(roadmapAge) || roadmapAge < 0 || roadmapAge > 30) {
    issues.push(`Stale or invalid roadmap evidence: ${roadmap.checked}`);
  }
  for (const [id, review] of Object.entries(releaseReviews)) {
    if (!products.has(id)) issues.push(`Unmatched review: ${id}`);
    if (!safeReleaseUrl(review.url)) issues.push(`Invalid source: ${id}`);
    const age = (now - new Date(`${review.checked}T00:00:00Z`)) / 86400000;
    if (!Number.isFinite(age) || age < 0 || age > 30)
      issues.push(`Stale or invalid evidence: ${id} (${review.checked})`);
  }
  for (const [id, item] of Object.entries(roadmap.items)) {
    if (!products.has(id)) issues.push(`Unmatched roadmap item: ${id}`);
    if (item.statusRecord) {
      const expected =
        roadmapStatus[roadmap.records[item.statusRecord]?.status];
      if (!expected || expected !== products.get(id)?.status) {
        issues.push(`Contradictory whole-entry status: ${id}`);
      }
    }
  }
  return {
    coverage: "ALL PREVIEW FIELDS INVENTORIED; NOT ALL LIFECYCLES CONFIRMED",
    rawPreviewBadges: [...original.values()].filter(s => s === "preview")
      .length,
    badgeDispositions: Object.fromEntries(
      ["preview", "ga", "nostatus"].map(status => [
        status,
        [...original].filter(
          ([id, raw]) =>
            raw === "preview" && products.get(id)?.status === status
        ).length,
      ])
    ),
    labels: labels.length,
    dispositions: Object.fromEntries(
      [...new Set(labels.map(l => l.disposition))].map(d => [
        d,
        labels.filter(l => l.disposition === d).length,
      ])
    ),
    unaccounted: labels
      .filter(l => l.disposition === "unaccounted")
      .map(l => l.path),
    unresolvedProducts: [
      ...new Set(
        labels
          .filter(l =>
            ["mixed", "unresolved", "unaccounted"].includes(l.disposition)
          )
          .map(l => l.owner)
      ),
    ],
    corrections: [...products.values()]
      .filter(p => p.status !== original.get(p.id))
      .map(p => ({ id: p.id, from: original.get(p.id), to: p.status })),
    issues,
    entries: labels,
  };
}

export const normalizeRoadmapRecord = (payload, id) =>
  normalizeReleaseRecord(payload, id, false);
export const normalizeAzureUpdate = (payload, id) =>
  normalizeReleaseRecord(payload, id, true);

function normalizeReleaseRecord(payload, id, azure) {
  if (!Array.isArray(payload?.value) || payload.value.length !== 1) {
    throw new Error(`Roadmap ${id}: expected exactly one matching record`);
  }
  const record = payload.value[0];
  if (!record || String(record.id) !== id || !/^\d+$/.test(id))
    throw new Error(`Roadmap ID mismatch: ${id}`);
  const statuses = azure
    ? {
        Launched: "ga",
        "In preview": "preview",
        "In development": "development",
      }
    : roadmapStatus;
  if (!Object.hasOwn(statuses, record.status))
    throw new Error(`Unknown roadmap status: ${record.status}`);
  for (const field of ["title", "description", "modified"]) {
    if (typeof record[field] !== "string" || !record[field].trim())
      throw new Error(`Missing roadmap ${field}: ${id}`);
  }
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(record.modified) ||
    !Number.isFinite(Date.parse(record.modified))
  )
    throw new Error(`Invalid roadmap modified date: ${id}`);
  formatReleaseDate(record.modified.slice(0, 10));
  const scopeFields = azure
    ? ["products"]
    : ["cloudInstances", "platforms", "releaseRings"];
  for (const field of [...scopeFields, "availabilities"]) {
    if (!Array.isArray(record[field]) || !record[field].length)
      throw new Error(`Missing roadmap ${field}: ${id}`);
  }
  for (const field of scopeFields) {
    if (record[field].some(value => typeof value !== "string" || !value.trim()))
      throw new Error(`Invalid roadmap ${field}: ${id}`);
  }
  for (const milestone of record.availabilities) {
    if (
      !milestone ||
      typeof milestone.ring !== "string" ||
      !(
        azure
          ? ["Preview", "Private Preview", "General Availability"]
          : record.releaseRings
      ).includes(milestone.ring) ||
      !Number.isInteger(milestone.year) ||
      ![
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ].includes(milestone.month)
    ) {
      throw new Error(`Invalid roadmap availability milestone: ${id}`);
    }
  }
  for (const [field, ring] of [
    ["privatePreviewAvailabilityDate", "Private Preview"],
    ["previewAvailabilityDate", "Preview"],
    ["generalAvailabilityDate", "General Availability"],
  ]) {
    if (
      field !== "privatePreviewAvailabilityDate" &&
      !Object.hasOwn(record, field)
    ) {
      throw new Error(`Missing roadmap milestone field ${field}: ${id}`);
    }
    if (record[field] != null) {
      formatRoadmapMonth(record[field]);
      const [year, month] = record[field].split("-").map(Number);
      const monthName = new Intl.DateTimeFormat("en-US", {
        month: "long",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(year, month - 1, 1)));
      if (
        !record.availabilities.some(
          a => a.ring === ring && a.year === year && a.month === monthName
        )
      ) {
        throw new Error(`Contradictory roadmap ${field}: ${id}`);
      }
    } else if (record.availabilities.some(a => a.ring === ring)) {
      throw new Error(`Missing roadmap ${field} for supplied milestone: ${id}`);
    }
  }
  return {
    id,
    url: azure
      ? `https://azure.microsoft.com/en-us/updates?id=${id}`
      : roadmapUrl(id),
    title: record.title,
    description: record.description,
    status: record.status,
    preview: record.previewAvailabilityDate || null,
    ...(azure
      ? { privatePreview: record.privatePreviewAvailabilityDate || null }
      : {}),
    ga: record.generalAvailabilityDate || null,
    modified: record.modified,
    ...(azure
      ? { products: record.products }
      : {
          clouds: record.cloudInstances,
          platforms: record.platforms,
          rings: record.releaseRings,
        }),
    milestones: record.availabilities,
  };
}

export async function fetchOfficial(url, fetcher = fetch) {
  if (!safeReleaseUrl(url))
    throw new Error(`Unapproved official source: ${url}`);
  const response = await fetcher(url, {
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`Source HTTP ${response.status}: ${url}`);
  if (response.url && !safeReleaseUrl(response.url))
    throw new Error(`Unapproved response URL: ${response.url}`);
  if (!response.body) throw new Error(`Empty source response: ${url}`);
  const length = Number(response.headers.get("content-length"));
  if (length > 8 * 1024 * 1024) throw new Error(`Source too large: ${url}`);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 8 * 1024 * 1024) throw new Error(`Source too large: ${url}`);
    chunks.push(chunk);
  }
  return {
    text: Buffer.concat(chunks).toString("utf8"),
    type: response.headers.get("content-type") || "",
  };
}

export function documentEvidence(text) {
  const clean = text.replace(/<(script|style|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const main = clean.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  // Community event pages use a named event body rather than a main/h1 article.
  const event = clean.match(
    /<div\b[^>]*class="[^"]*lia-g-message-body-occasion__[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  )?.[1];
  if (!(main && /<h1\b/i.test(main)) && !(event && /<title\b/i.test(clean))) {
    throw new Error("Missing official article body or heading");
  }
  const body = (event || main)
    .replace(/<(script|style|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (body.length < 200) throw new Error("Official article body is incomplete");
  return {
    extraction: event ? "community-event-body" : "main-article",
    fingerprint: fingerprint(body),
    modified:
      text.match(/<meta\s+name="updated_at"\s+content="([^"]+)"/i)?.[1] || null,
    contentDate:
      text.match(/<meta\s+name="ms\.date"\s+content="([^"]+)"/i)?.[1] || null,
    previewExcerpts: [...body.matchAll(/.{0,80}\bpreview\b.{0,180}/gi)].map(
      m => m[0]
    ),
    availabilityExcerpts: [
      ...body.matchAll(
        /.{0,80}(?:generally available|general availability).{0,180}/gi
      ),
    ].map(m => m[0]),
  };
}

export async function refreshEvidence(fetcher = fetch) {
  const sources = [
    ...new Set(
      Object.values(releaseReviews).flatMap(r => [
        r.url,
        ...(r.also || []).map(s => s.url),
      ])
    ),
  ].filter(
    url => !url.startsWith("https://www.microsoft.com/microsoft-365/roadmap?")
  );
  const results = [];
  // Bounded requests; each failure remains a failed row, never cached success.
  const jobs = [
    ...sources.map(url => {
      const source = new URL(url);
      if (
        source.hostname !== "azure.microsoft.com" ||
        source.pathname !== "/en-us/updates"
      ) {
        return { kind: "documentation", url };
      }
      const id = source.searchParams.get("id");
      if (!/^\d+$/.test(id || ""))
        throw new Error(`Unmatched Azure update source: ${url}`);
      const endpoint = new URL(
        "https://www.microsoft.com/releasecommunications/api/v2/azure"
      );
      endpoint.searchParams.set("filter", `id eq '${id}'`);
      return { kind: "azure", id, url: endpoint.href };
    }),
    ...[
      ...new Set([
        ...Object.keys(roadmap.records),
        ...Object.values(featureRoadmapLinks).flat(),
      ]),
    ].map(id => {
      const url = new URL(
        "https://www.microsoft.com/releasecommunications/api/v2/m365"
      );
      url.searchParams.set("filter", `id eq ${id}`);
      return { kind: "roadmap", id, url: url.href };
    }),
  ];
  for (let offset = 0; offset < jobs.length; offset += 4) {
    await Promise.all(
      jobs.slice(offset, offset + 4).map(async job => {
        try {
          const { text, type } = await fetchOfficial(job.url, fetcher);
          if (job.kind === "roadmap" || job.kind === "azure") {
            if (!type.includes("json"))
              throw new Error("Expected roadmap JSON content type");
            const observed = (
              job.kind === "azure"
                ? normalizeAzureUpdate
                : normalizeRoadmapRecord
            )(JSON.parse(text), job.id);
            const previous =
              job.kind === "roadmap" ? roadmap.records[job.id] : null;
            const changes = previous
              ? ["status", "preview", "ga"].filter(
                  k => (previous[k] || null) !== observed[k]
                )
              : [];
            if (
              previous &&
              previous.modified !== observed.modified.slice(0, 10)
            )
              changes.push("modified");
            // Full observed scope and description are retained for human adjudication.
            results.push({
              ...job,
              outcome: changes.length
                ? "changed-review-required"
                : "observed-not-reverified",
              changes,
              observed,
            });
          } else {
            if (!type.includes("html"))
              throw new Error("Expected official documentation HTML");
            const observed = documentEvidence(text);
            const changes = Object.entries(releaseReviews)
              .filter(
                ([, review]) =>
                  review.url === job.url &&
                  review.modified &&
                  observed.modified &&
                  !observed.modified.startsWith(review.modified)
              )
              .map(
                ([id]) =>
                  `${id}: source-updated date differs from reviewed date`
              );
            results.push({
              ...job,
              outcome: changes.length
                ? "changed-review-required"
                : "observed-not-reverified",
              changes,
              observed,
            });
          }
        } catch (error) {
          results.push({ ...job, outcome: "failed", error: error.message });
        }
      })
    );
  }
  return {
    observedAt: new Date().toISOString(),
    results: results.toSorted((a, b) => a.url.localeCompare(b.url)),
  };
}
