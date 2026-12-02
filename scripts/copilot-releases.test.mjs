import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  applyReleaseReviews,
  familyReleaseSources,
  formatReleaseDate,
  productReleaseSources,
  releaseReviews,
  releaseSources,
  releasesChecked,
  safeReleaseUrl,
  sourcesForProduct,
} from "../public/copilot-agentic-platform/releases.js";

const html = await readFile(
  new URL("../public/copilot-agentic-platform/index.html", import.meta.url),
  "utf8"
);
const catalog = JSON.parse(
  html.match(/id="catalog-data">([\s\S]*?)<\/script>/)[1]
);
const families = catalog.layers.flatMap(layer => layer.families);
const products = families.flatMap(family => family.products);
const byId = new Map(products.map(product => [product.id, product]));

test("only exact, verified lifecycle evidence updates catalog labels", () => {
  const updated = structuredClone(catalog);
  applyReleaseReviews(updated);
  const after = updated.layers.flatMap(layer =>
    layer.families.flatMap(family => family.products)
  );
  for (const product of after) {
    const review = releaseReviews[product.id];
    assert.equal(
      product.status,
      review?.verdict === "verified"
        ? review.status
        : review && byId.get(product.id).status === "preview"
          ? "nostatus"
          : byId.get(product.id).status,
      product.id
    );
  }
  const statuses = Object.fromEntries(after.map(p => [p.id, p.status]));
  assert.equal(statuses["p-azure-sre-agent"], "ga");
  assert.equal(statuses["p-github-copilot-cli"], "ga");
  assert.equal(statuses["p-computer-use"], "ga");
  assert.equal(statuses["p-github-copilot-app-desktop"], "ga");
  assert.equal(statuses["p-microsoft-copilot-harness"], "ga");
  assert.equal(statuses["p-customer-conversation-harness"], "preview");
  const firstPass = structuredClone(after);
  applyReleaseReviews(updated);
  assert.deepEqual(
    updated.layers.flatMap(l => l.families.flatMap(f => f.products)),
    firstPass
  );
});

test("review records and source mappings reference current exact catalog IDs", () => {
  const statuses = new Set(catalog.statuses.map(status => status.id));
  for (const [id, review] of Object.entries(releaseReviews)) {
    assert.ok(byId.has(id), id);
    assert.ok(["verified", "mixed", "unresolved"].includes(review.verdict), id);
    assert.ok(review.title && review.scope, id);
    assert.ok(safeReleaseUrl(review.url), id);
    assert.ok(review.checked <= releasesChecked, id);
    for (const date of [review.published, review.modified].filter(Boolean)) {
      assert.ok(date <= review.checked, id);
      assert.doesNotThrow(() => formatReleaseDate(date));
    }
    if (review.verdict === "verified") {
      assert.ok(statuses.has(review.status), id);
    } else {
      assert.equal(review.status, undefined, "mixed scope must not override");
    }
    for (const change of review.changes || []) {
      assert.ok(change.title && change.summary);
      assert.ok(safeReleaseUrl(change.url));
      assert.ok(change.published <= releasesChecked);
    }
  }
  for (const [id, sources] of Object.entries(familyReleaseSources)) {
    assert.ok(
      families.some(family => family.id === id),
      id
    );
    assert.ok(
      sources.every(source => releaseSources[source]),
      id
    );
  }
  for (const [id, sources] of Object.entries(productReleaseSources)) {
    assert.ok(byId.has(id), id);
    assert.ok(
      sources.every(source => releaseSources[source]),
      id
    );
  }
  for (const source of Object.values(releaseSources)) {
    assert.ok(safeReleaseUrl(source.url), source.url);
    assert.ok(source.scope);
  }
});

test("change-source coverage never implies lifecycle confirmation", () => {
  assert.ok(sourcesForProduct("p-power-apps", "f-power-platform").length);
  assert.equal(releaseReviews["p-power-apps"], undefined);
  assert.deepEqual(sourcesForProduct("p-future", "f-github-copilot-copy"), []);
  assert.deepEqual(
    sourcesForProduct("p-azure-sre-agent-copy", "f-unknown"),
    []
  );
  assert.equal(
    sourcesForProduct("p-azure-sre-agent", "f-azure-ai-data-and-compute")[0],
    releaseSources.sre
  );
  assert.equal(releaseReviews["p-azure-cosmos-db"].status, "ga");
});

test("official evidence links require HTTPS and exact credential-free hosts", () => {
  for (const value of [
    "https://blog.github.com/changelog/",
    "https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new#may-2026",
    "https://docs.github.com/en/copilot/",
    "https://techcommunity.microsoft.com/blog/appsonazureblog/",
  ]) {
    assert.ok(safeReleaseUrl(value), value);
  }
  for (const value of [
    "http://blog.github.com/changelog/",
    "https://blog.github.com.evil.example/changelog/",
    "https://evil.example/?next=https://learn.microsoft.com",
    "https://blog.github.com@evil.example/",
    "https://user:password@learn.microsoft.com/",
    "https://blog.github.com:8443/",
    "//learn.microsoft.com/",
    "javascript:alert(1)",
    "/relative",
    undefined,
  ]) {
    assert.equal(safeReleaseUrl(value), false, String(value));
  }
});

test("release dates preserve month precision and reject invalid calendar dates", () => {
  assert.equal(formatReleaseDate("2026-05"), "May 2026");
  assert.equal(formatReleaseDate("2026-03-10"), "March 10, 2026");
  for (const date of ["2026-02-30", "2026-13", "2026-00", "May 2026"]) {
    assert.throws(() => formatReleaseDate(date), /Invalid release date/);
  }
});

test("app snapshot includes dated app changes without relabeling previews as GA", () => {
  const app = releaseReviews["p-github-copilot-app-desktop"];
  assert.equal(app.status, "ga");
  assert.equal(app.published, "2026-06-17");
  assert.match(app.url, /2026-06-17-github-copilot-app-generally-available/);
  const changes = app.changes;
  assert.deepEqual(
    changes.map(change => change.published),
    changes
      .map(change => change.published)
      .toSorted()
      .reverse()
  );
  const ignite = changes.find(change => /Ignite/.test(change.title));
  assert.match(ignite.summary, /Azure DevOps.*browser use.*public previews/);
  assert.match(ignite.summary, /Enterprise Server support is GA/);
  assert.match(ignite.summary, /Cloud sessions are unavailable/);
  assert.match(changes[0].title, /public preview/);
  assert.match(html, /Not reverified in this refresh/);
  assert.match(html, /inventory coverage is not availability confirmation/);
  assert.ok(
    html.indexOf("applyReleaseReviews(catalog, enrichment)") <
      html.indexOf("const statusTotals")
  );
});
