import { readFile } from "node:fs/promises";
import {
  fingerprint,
  inventoryPreviewLabels,
  lifecycleReport,
  readPlatform,
  refreshEvidence,
} from "./copilot-lifecycle.mjs";
import {
  applyReleaseReviews,
  releaseReviews,
  releasesChecked,
  sourcesForProduct,
} from "../public/copilot-agentic-platform/releases.js";
import { roadmap } from "../public/copilot-agentic-platform/roadmap.js";

const args = process.argv.slice(2);
if (
  args.some(arg => !["--inventory", "--refresh"].includes(arg)) ||
  args.length > 1
) {
  throw new Error(
    "Usage: node scripts/copilot-releases-report.mjs [--inventory | --refresh]"
  );
}
const { catalog, enrichment } = await readPlatform();
if (args[0] === "--inventory") {
  console.log(
    JSON.stringify(
      inventoryPreviewLabels(catalog, enrichment).map(
        ({ path, owner, fingerprint }) => ({ path, owner, fingerprint })
      ),
      null,
      2
    )
  );
  process.exit(0);
}
const preview = lifecycleReport(catalog, enrichment);
const displayed = structuredClone(catalog);
applyReleaseReviews(displayed);
const displayedStatuses = new Map(
  displayed.layers.flatMap(layer =>
    layer.families.flatMap(family => family.products.map(p => [p.id, p.status]))
  )
);
const entries = catalog.layers.flatMap(layer =>
  layer.families.flatMap(family =>
    family.products.map(product => {
      const review = releaseReviews[product.id];
      return {
        id: product.id,
        name: product.name,
        layer: layer.id,
        family: family.id,
        catalogStatus: product.status,
        displayedStatus: displayedStatuses.get(product.id),
        lifecycleReview: review?.verdict || "unprocessed",
        reason: review
          ? review.scope
          : "No exact lifecycle evidence adjudicated in this refresh. Existing label retained, not confirmed; a mapped source is navigation only.",
        checked: review?.checked || null,
        evidence: review || null,
        changeSources: sourcesForProduct(product.id, family.id),
      };
    })
  )
);
const report = {
  coverage: "PARTIAL",
  snapshot: releasesChecked,
  count: entries.length,
  verified: entries.filter(entry => entry.lifecycleReview === "verified")
    .length,
  mixed: entries.filter(entry => entry.lifecycleReview === "mixed").length,
  unresolved: entries.filter(entry => entry.lifecycleReview === "unresolved")
    .length,
  unprocessed: entries.filter(entry => entry.lifecycleReview === "unprocessed")
    .length,
  withChangeSources: entries.filter(entry => entry.changeSources.length).length,
  scope:
    "Every current catalog entry and every Preview-bearing data field is enumerated. Inventory coverage is not availability confirmation. Original snapshot labels are retained as provenance; unresolved Preview badges display Status not stated. Roadmap evidence is included.",
  preview,
  roadmap,
  entries,
};
if (args[0] === "--refresh") {
  report.refresh = await refreshEvidence();
  const baseline = JSON.parse(
    await readFile(
      new URL("./fixtures/copilot-lifecycle-sources.json", import.meta.url),
      "utf8"
    )
  );
  for (const result of report.refresh.results) {
    if (!result.observed) continue;
    const observed = fingerprint(JSON.stringify(result.observed));
    result.fingerprint = observed;
    if (!baseline[result.url]) result.outcome = "unreviewed-source";
    else if (baseline[result.url] !== observed)
      result.outcome = "changed-review-required";
  }
  // An observation never refreshes verification timestamps or promotes a status.
  report.refresh.requiresAdjudication = report.refresh.results.some(
    result => result.outcome !== "observed-not-reverified"
  );
  if (report.refresh.requiresAdjudication) process.exitCode = 1;
}
if (preview.unaccounted.length || preview.issues.length) process.exitCode = 1;
console.log(JSON.stringify(report, null, 2));
