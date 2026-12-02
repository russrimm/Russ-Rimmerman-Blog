import { readFile } from "node:fs/promises";
import {
  releaseReviews,
  releasesChecked,
  sourcesForProduct,
} from "../public/copilot-agentic-platform/releases.js";

const html = await readFile(
  new URL("../public/copilot-agentic-platform/index.html", import.meta.url),
  "utf8"
);
const catalog = JSON.parse(
  html.match(/id="catalog-data">([\s\S]*?)<\/script>/)[1]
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
        displayedStatus:
          review?.verdict === "verified" ? review.status : product.status,
        lifecycleReview: review?.verdict || "unprocessed",
        reason: review
          ? review.scope
          : "No exact lifecycle evidence adjudicated in this refresh. Existing label retained, not confirmed; a mapped source is navigation only.",
        checked: review ? releasesChecked : null,
        evidence: review || null,
        changeSources: sourcesForProduct(product.id, family.id),
      };
    })
  )
);
console.log(
  JSON.stringify(
    {
      coverage: "PARTIAL",
      snapshot: releasesChecked,
      count: entries.length,
      verified: entries.filter(entry => entry.lifecycleReview === "verified")
        .length,
      mixed: entries.filter(entry => entry.lifecycleReview === "mixed").length,
      unprocessed: entries.filter(
        entry => entry.lifecycleReview === "unprocessed"
      ).length,
      withChangeSources: entries.filter(entry => entry.changeSources.length)
        .length,
      scope:
        "Every current catalog entry is enumerated. Only explicit verified records confirm lifecycle; links and roadmap forecasts do not. This report does not include PR #241's separate roadmap review.",
      entries,
    },
    null,
    2
  )
);
