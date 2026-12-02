import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  formatRoadmapMonth,
  roadmap,
  roadmapUrl,
} from "../public/copilot-agentic-platform/roadmap.js";

const html = await readFile(
  new URL("../public/copilot-agentic-platform/index.html", import.meta.url),
  "utf8"
);
const readInline = id =>
  JSON.parse(
    html.match(
      new RegExp(
        `<script type="application/json" id="${id}">([\\s\\S]*?)</script>`
      )
    )[1]
  );
const products = new Map(
  readInline("catalog-data").layers.flatMap(layer =>
    layer.families.flatMap(family =>
      family.products.map(product => [product.id, product])
    )
  )
);

test("roadmap evidence matches real catalog entries and explicit record statuses", () => {
  const statuses = {
    Launched: "ga",
    "Rolling out": "rolling",
    "In development": "development",
  };
  for (const [id, item] of Object.entries(roadmap.items)) {
    assert.ok(products.has(id), id);
    assert.ok(item.note, id);
    for (const recordId of item.records) {
      const record = roadmap.records[recordId];
      assert.ok(record, recordId);
      assert.ok(record.clouds && record.platforms && record.modified, recordId);
      assert.ok(record.status in statuses, recordId);
      for (const month of [record.preview, record.ga].filter(Boolean)) {
        assert.match(month, /^\d{4}-\d{2}$/);
        assert.doesNotThrow(() => formatRoadmapMonth(month));
      }
      assert.equal(
        roadmapUrl(recordId),
        `https://www.microsoft.com/microsoft-365/roadmap?id=${recordId}`
      );
    }
    if (item.statusRecord) {
      assert.ok(item.records.includes(item.statusRecord), id);
      assert.equal(
        products.get(id).status,
        statuses[roadmap.records[item.statusRecord].status],
        id
      );
    }
  }
});

test("month precision and absent milestones are preserved without inferring completion", () => {
  assert.equal(formatRoadmapMonth("2027-01"), "January 2027");
  assert.throws(() => formatRoadmapMonth("2027-01-01"));
  assert.throws(() => formatRoadmapMonth("2026-13"));
  assert.throws(() => roadmapUrl("565216&other=value"));
  assert.equal(roadmap.records["565216"].preview, undefined);
  assert.equal(roadmap.records["551195"].ga, "2026-11");
  assert.equal(roadmap.records["551195"].status, "In development");
  assert.equal(roadmap.records["503955"].status, "Rolling out");
  assert.equal(roadmap.items["p-copilot-workspaces"].statusRecord, undefined);
  assert.equal(roadmap.items["p-planner-agent"].statusRecord, undefined);
});

test("memory guidance no longer denies the launched inactive-memory retention capability", () => {
  const enrichment = readInline("enrichment-data").items;
  for (const id of [
    "p-copilot-memory-and-personalization",
    "p-copilot-memory-and-personalization-controls",
  ]) {
    const highlights = enrichment[id].highlights.join(" ");
    assert.doesNotMatch(highlights, /retention policies.*don't apply/i);
    assert.match(highlights, /inactive Copilot memory items as launched/);
  }
});

test("GitHub Copilot app is generally available with its official launch evidence", () => {
  const id = "p-github-copilot-app-desktop";
  assert.equal(products.get(id).status, "ga");
  const evidence = readInline("enrichment-data").items[id];
  assert.match(
    evidence.note,
    /Generally available for macOS, Windows, and Linux/
  );
  assert.match(evidence.note, /June 17, 2026/);
  assert.ok(
    evidence.also.some(
      source =>
        source.url ===
        "https://blog.github.com/changelog/2026-06-17-github-copilot-app-generally-available/"
    )
  );
});
