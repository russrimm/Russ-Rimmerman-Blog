import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  documentEvidence,
  fetchOfficial,
  fingerprint,
  inventoryPreviewLabels,
  lifecycleReport,
  normalizeRoadmapRecord,
  normalizeAzureUpdate,
  readPlatform,
  refreshEvidence,
} from "./copilot-lifecycle.mjs";
import {
  applyReleaseReviews,
  releaseReviews,
} from "../public/copilot-agentic-platform/releases.js";
import { enrichmentCorrections } from "../public/copilot-agentic-platform/preview-audit.js";
import { roadmapStatus } from "../public/copilot-agentic-platform/roadmap.js";

const checkedAt = new Date("2026-12-02T12:00:00Z");
const platform = await readPlatform();
const payload = () => ({
  value: [
    {
      id: 552589,
      title: "Copilot Tuning templates",
      description: "Exact templates feature, not the entire tuning product.",
      status: "In development",
      modified: "2026-11-30T12:00:00Z",
      cloudInstances: ["Worldwide (Standard Multi-Tenant)"],
      platforms: ["Web"],
      releaseRings: ["General Availability"],
      previewAvailabilityDate: null,
      generalAvailabilityDate: "2026-06",
      availabilities: [
        { ring: "General Availability", year: 2026, month: "June" },
      ],
    },
  ],
});

test("every Preview field has an explicit, fingerprinted coverage disposition", async () => {
  const inventory = inventoryPreviewLabels(
    platform.catalog,
    platform.enrichment
  );
  const fixture = JSON.parse(
    await readFile(
      new URL("./fixtures/copilot-preview-inventory.json", import.meta.url),
      "utf8"
    )
  );
  assert.deepEqual(
    inventory.map(({ path, owner, fingerprint }) => ({
      path,
      owner,
      fingerprint,
    })),
    fixture,
    "Review each added/changed designation before updating the fixture"
  );
  const report = lifecycleReport(
    platform.catalog,
    platform.enrichment,
    checkedAt
  );
  assert.equal(report.rawPreviewBadges, 54);
  assert.deepEqual(report.badgeDispositions, {
    preview: 14,
    ga: 20,
    nostatus: 20,
  });
  assert.deepEqual(report.unaccounted, []);
  assert.deepEqual(report.issues, []);
  assert.ok(report.unresolvedProducts.includes("p-project-manager-agent"));
  const changed = structuredClone(platform.enrichment);
  changed["unmatched-feature"] = { note: "New feature in Preview" };
  assert.deepEqual(
    lifecycleReport(platform.catalog, changed, checkedAt).unaccounted,
    ["enrichment.unmatched-feature.note"]
  );
});

test("harness GA and supported evolving ALM do not erase preview subfeatures", () => {
  const catalog = structuredClone(platform.catalog);
  const enrichment = structuredClone(platform.enrichment);
  applyReleaseReviews(catalog, enrichment);
  const harness = catalog.layers
    .flatMap(l => l.families.flatMap(f => f.products))
    .find(p => p.id === "p-microsoft-copilot-harness");
  assert.equal(harness.status, "ga");
  assert.equal(releaseReviews[harness.id].published, "2026-08-03");
  assert.match(enrichment[harness.id].alm, /Supported; evolving/);
  assert.match(
    enrichment[harness.id].note,
    /authoring, memory, and upgrades.*previews/
  );
  assert.match(enrichment[harness.id].note, /576272.*In development/);
  assert.match(
    releaseReviews[
      "p-github-advanced-security-with-copilot-autofix-and-secret-scanning"
    ].scope,
    /Azure DevOps.*different platform/
  );
  const note = enrichmentCorrections["p-azure-ai-content-safety"].note;
  assert.match(
    note,
    /Groundedness detection.*not included in that retirement list/
  );
  assert.equal(
    releaseReviews["p-runtime-protection-for-local-ai-agents"].status,
    "preview"
  );
});

test("stale checks, unmatched reviews, and whole-entry contradictions are explicit", () => {
  const stale = lifecycleReport(
    platform.catalog,
    platform.enrichment,
    new Date("2027-01-03T00:00:00Z")
  );
  assert.ok(stale.issues.some(i => i.includes("Stale")));
  const id = "unmatched-review";
  releaseReviews[id] = { ...releaseReviews["p-microsoft-copilot-harness"] };
  const matched = "p-employee-self-service";
  const previous = releaseReviews[matched];
  releaseReviews[matched] = { ...releaseReviews[id], status: "preview" };
  try {
    const report = lifecycleReport(
      platform.catalog,
      platform.enrichment,
      checkedAt
    );
    assert.ok(report.issues.includes(`Unmatched review: ${id}`));
    assert.ok(
      report.issues.includes(`Contradictory whole-entry status: ${matched}`)
    );
  } finally {
    delete releaseReviews[id];
    if (previous) releaseReviews[matched] = previous;
    else delete releaseReviews[matched];
  }
});

test("roadmap mapping uses status, never an elapsed GA forecast", () => {
  const record = normalizeRoadmapRecord(payload(), "552589");
  assert.equal(roadmapStatus[record.status], "development");
  assert.equal(record.ga, "2026-06");
  assert.equal(record.preview, null);
  assert.deepEqual(record.platforms, ["Web"]);
  const changed = payload();
  changed.value[0].platforms = ["Windows"];
  assert.notEqual(
    fingerprint(JSON.stringify(normalizeRoadmapRecord(changed, "552589"))),
    fingerprint(JSON.stringify(record))
  );
});

test("malformed, unmatched, unknown, and inconsistent roadmap data fail closed", () => {
  const cases = [
    p => {
      p.value = [];
    },
    p => {
      p.value.push(p.value[0]);
    },
    p => {
      p.value[0].id = 1;
    },
    p => {
      p.value[0].status = "Probably launched";
    },
    p => {
      p.value[0].title = "";
    },
    p => {
      p.value[0].description = null;
    },
    p => {
      p.value[0].modified = "2026-02-30T00:00:00Z";
    },
    p => {
      p.value[0].platforms = [];
    },
    p => {
      p.value[0].cloudInstances = [null];
    },
    p => {
      p.value[0].releaseRings = [];
    },
    p => {
      p.value[0].availabilities = [];
    },
    p => {
      p.value[0].generalAvailabilityDate = "2026-13";
    },
    p => {
      p.value[0].generalAvailabilityDate = null;
    },
    p => {
      delete p.value[0].previewAvailabilityDate;
    },
    p => {
      p.value[0].availabilities[0].month = "May";
    },
  ];
  for (const mutate of cases) {
    const p = payload();
    mutate(p);
    assert.throws(() => normalizeRoadmapRecord(p, "552589"));
  }
});

test("Azure Updates uses its exact structured record, not the HTML listing shell", () => {
  const p = payload();
  p.value[0].id = "563481";
  p.value[0].products = ["Microsoft Foundry"];
  p.value[0].status = "Launched";
  const result = normalizeAzureUpdate(p, "563481");
  assert.equal(result.ga, "2026-06");
  assert.equal(result.status, "Launched");
  assert.equal(
    result.url,
    "https://azure.microsoft.com/en-us/updates?id=563481"
  );
  assert.equal(result.clouds, undefined);
  p.value[0].products = [];
  assert.throws(() => normalizeAzureUpdate(p, "563481"), /products/);
});

test("source failures and disallowed redirects cannot become observations", async () => {
  const url = "https://learn.microsoft.com/en-us/copilot/overview";
  await assert.rejects(
    fetchOfficial("https://learn.microsoft.com.attacker.test/"),
    /Unapproved/
  );
  await assert.rejects(
    fetchOfficial(url, async () => new Response("", { status: 503 })),
    /503/
  );
  await assert.rejects(
    fetchOfficial(url, async (_, options) => {
      assert.equal(options.redirect, "error");
      assert.ok(options.signal instanceof AbortSignal);
      throw new Error("redirect or timeout");
    }),
    /redirect or timeout/
  );
  await assert.rejects(
    fetchOfficial(url, async () => new Response(null)),
    /Empty/
  );
  await assert.rejects(
    fetchOfficial(
      url,
      async () =>
        new Response("x", { headers: { "content-length": 9 * 1024 * 1024 } })
    ),
    /too large/
  );
  const failed = await refreshEvidence(
    async () =>
      new Response("<html>sign in</html>", {
        headers: { "content-type": "text/html" },
      })
  );
  assert.ok(failed.results.length >= 100);
  assert.ok(
    failed.results.every(
      row => row.outcome === "failed" && row.error && !row.observed
    )
  );
});

test("source content and metadata drift are observable without reverifying decisions", () => {
  const html = `<meta name="updated_at" content="2026-11-17"><main><h1>Feature</h1><p>${"Available feature. ".repeat(20)} Preview is limited to authoring.</p></main>`;
  const evidence = documentEvidence(html);
  assert.ok(evidence.previewExcerpts.length);
  assert.equal(evidence.modified, "2026-11-17");
  assert.notEqual(
    evidence.fingerprint,
    documentEvidence(html.replace("limited to authoring", "limited to memory"))
      .fingerprint
  );
  assert.notEqual(
    fingerprint(JSON.stringify(evidence)),
    fingerprint(
      JSON.stringify(documentEvidence(html.replace("2026-11-17", "2026-11-18")))
    )
  );
  assert.throws(
    () => documentEvidence("<main><h1>Sign in</h1></main>"),
    /incomplete/
  );
  assert.throws(() => documentEvidence("<h1>Feature</h1>"), /Missing/);
  assert.equal(
    releaseReviews["p-microsoft-copilot-harness"].checked,
    "2026-12-02"
  );
});
