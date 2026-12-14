import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  fingerprint,
  readPlatform,
  refreshEvidence,
} from "./copilot-lifecycle.mjs";
import { releaseReviews } from "../public/copilot-agentic-platform/releases.js";
import {
  roadmap,
  roadmapStatus,
} from "../public/copilot-agentic-platform/roadmap.js";
import { gatePatch, failingTestNames } from "./lib/platform-gate.mjs";
import {
  checkLink,
  checkLinks,
  classifyUrl,
  extractPageEvidence,
  extractUrls,
  lifecycleExcerpts,
  titlesMatch,
} from "./lib/platform-links.mjs";
import {
  corroborateByText,
  runLlmChecks,
  validateLlmVerdict,
} from "./lib/platform-llm.mjs";
import { checkNames } from "./lib/platform-names.mjs";
import {
  BRANCH,
  BOT_EMAIL,
  ISSUE_TITLE,
  planPublication,
  publish,
} from "./lib/platform-publish.mjs";
import {
  analyzeRoadmap,
  buildRoadmapPatch,
  diffRoadmapRecord,
} from "./lib/platform-roadmap.mjs";
import {
  categorizeItem,
  isActionable,
  renderMarkdown,
  renderTable,
  renderTrackerBody,
} from "./lib/platform-report.mjs";
import {
  applyBaseline,
  parseChangelogFeed,
  verifyPlatform,
} from "./lib/platform-verify.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const noSleep = async () => {};
const html = (body, head = "") =>
  `<html><head><title>Page</title>${head}</head><main><h1>Heading</h1>${body}</main></html>`;
const respond = (body, init = {}) =>
  new Response(body, {
    status: 200,
    headers: { "content-type": "text/html" },
    ...init,
  });

// ---------------------------------------------------------------- links

test("URLs are extracted without trailing punctuation and classified", () => {
  assert.deepEqual(
    extractUrls(
      "See https://learn.microsoft.com/en-us/copilot/. Then (https://docs.github.com/a)"
    ),
    ["https://learn.microsoft.com/en-us/copilot/", "https://docs.github.com/a"]
  );
  assert.equal(classifyUrl("http://www.w3.org/2000/svg").kind, "skip");
  assert.equal(classifyUrl("https://www.russrimmerman.com/x/").kind, "skip");
  assert.deepEqual(
    classifyUrl("https://www.microsoft.com/microsoft-365/roadmap?id=503955"),
    { kind: "roadmap-ui", id: "503955" }
  );
  assert.equal(
    classifyUrl("https://learn.microsoft.com/en-us/x").kind,
    "check"
  );
});

test("link checks distinguish ok, moved, broken, and unreachable", async () => {
  const url = "https://learn.microsoft.com/en-us/copilot/";
  const run = (responses, extra = {}) => {
    const calls = [];
    const fetcher = async (target, options) => {
      calls.push([target, options.redirect]);
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return next;
    };
    return checkLink(url, { fetcher, sleep: noSleep, ...extra }).then(r => ({
      ...r,
      calls,
    }));
  };
  const ok = await run([respond(html("<p>Body</p>"))]);
  assert.equal(ok.outcome, "ok");
  assert.equal(ok.calls[0][1], "manual");

  const moved = await run([
    respond("", { status: 301, headers: { location: "/en-us/copilot/new/" } }),
    respond(html("<p>Body</p>")),
  ]);
  assert.equal(moved.outcome, "moved");
  assert.equal(
    moved.finalUrl,
    "https://learn.microsoft.com/en-us/copilot/new/"
  );

  const temporary = await run([
    respond("", { status: 302, headers: { location: "/en-us/copilot/x/" } }),
    respond(html("<p>Body</p>")),
  ]);
  assert.equal(temporary.outcome, "ok");

  assert.equal((await run([respond("", { status: 404 })])).outcome, "broken");
  assert.equal(
    (await run([respond("", { status: 403 })])).outcome,
    "unreachable"
  );
  // A transient failure is retried before it is believed.
  assert.equal(
    (await run([respond("", { status: 503 }), respond(html("<p>x</p>"))]))
      .outcome,
    "ok"
  );
  assert.equal(
    (await run([new Error("timeout"), new Error("timeout")])).outcome,
    "unreachable"
  );
  const insecure = await run([
    respond("", { status: 301, headers: { location: "http://example.com/" } }),
  ]);
  assert.equal(insecure.outcome, "unreachable");
  const loop = Array.from({ length: 8 }, () =>
    respond("", { status: 302, headers: { location: url } })
  );
  assert.equal((await run(loop)).outcome, "unreachable");
});

test("anchors and retitled pages are reported with their evidence", async () => {
  const url = "https://learn.microsoft.com/en-us/copilot/whats-new#may-2026";
  const page = html('<h2 id="april-2026">April</h2>', "");
  const missing = await checkLink(url, {
    fetcher: async () => respond(page),
    sleep: noSleep,
  });
  assert.equal(missing.outcome, "fragment-missing");
  const present = await checkLink(url, {
    fetcher: async () => respond(html('<h2 id="may-2026">May</h2>')),
    sleep: noSleep,
  });
  assert.equal(present.outcome, "ok");
  const drift = await checkLink("https://learn.microsoft.com/en-us/copilot/", {
    fetcher: async () => respond(html("<p>x</p>")),
    expectedTitle: "Configure Dataverse retention policies",
    sleep: noSleep,
  });
  assert.equal(drift.outcome, "title-drift");
  assert.ok(
    titlesMatch("What is Microsoft Copilot?", [
      "What is Microsoft Copilot? - Microsoft Learn",
    ])
  );
  assert.equal(
    titlesMatch("Configure Dataverse retention", ["Heading"]),
    false
  );
});

test("lifecycle sentences are quoted from the page body, not its chrome", () => {
  const evidence = extractPageEvidence(
    `<html><head><title>Agent Foo</title><meta name="updated_at" content="2026-12-01"></head><nav>Preview menu</nav><main><h1>Agent Foo</h1><p>Agent Foo is generally available for all tenants. The memory feature is in preview and may change.</p></main></html>`
  );
  assert.equal(evidence.updated, "2026-12-01");
  assert.equal(evidence.excerpts.length, 2);
  assert.ok(evidence.excerpts.every(text => !text.includes("menu")));
  assert.deepEqual(
    lifecycleExcerpts(
      "Nothing relevant here at all. Another plain sentence follows."
    ),
    []
  );
});

// ---------------------------------------------------------------- names

test("official names are enforced without flagging history, URLs, or domains", () => {
  const findings = checkNames([
    {
      path: "a",
      text: "Build with copilot studio and Github Copilot. Use Azure AI Foundry for models.",
    },
    {
      path: "b",
      text: "Formerly Azure AI Studio and Azure AI Foundry. See https://github.com/x and github.com for code. GitHub Copilot, Microsoft 365 Copilot, and Copilot Studio are correct.",
    },
    { path: "c", text: "The M365 Copilot app and Azure AD sign-in." },
  ]);
  const summary = findings.map(f => `${f.path}:${f.found}->${f.expected}`);
  assert.deepEqual(summary.toSorted(), [
    "a:Azure AI Foundry->Microsoft Foundry",
    "a:Github Copilot->GitHub Copilot",
    "a:copilot studio->Copilot Studio",
    "c:Azure AD->Microsoft Entra ID",
    "c:M365 Copilot->Microsoft 365 Copilot",
  ]);
});

// -------------------------------------------------------------- roadmap

const embedded = {
  title: "Retention for Copilot Memory",
  status: "Launched",
  ga: "2026-09",
  modified: "2026-11-03",
  clouds: "Worldwide, GCC",
  platforms: "Web",
};
const observed = (over = {}) => ({
  id: "569612",
  title: "Microsoft Copilot (Microsoft 365): Retention for Copilot Memory",
  status: "Launched",
  preview: null,
  ga: "2026-09",
  modified: "2026-11-03T05:00:00Z",
  clouds: ["Worldwide (Standard Multi-Tenant)", "GCC"],
  platforms: ["Web"],
  ...over,
});

test("roadmap drift compares the feed field by field", () => {
  assert.deepEqual(diffRoadmapRecord(embedded, observed()), []);
  const diffs = diffRoadmapRecord(
    embedded,
    observed({ status: "Rolling out", ga: "2027-01", preview: "2026-12" })
  );
  assert.deepEqual(
    diffs.map(d => d.field),
    ["status", "preview", "ga"]
  );
  const retitled = diffRoadmapRecord(
    embedded,
    observed({ title: "Something else entirely" })
  );
  assert.equal(retitled[0].informational, true);
});

const platform = await readPlatform();
const rawProducts = new Map(
  platform.catalog.layers.flatMap(l =>
    l.families.flatMap(f => f.products.map(p => [p.id, p]))
  )
);
const roadmapSource = await readFile(
  new URL("../public/copilot-agentic-platform/roadmap.js", import.meta.url),
  "utf8"
);
const roadmapRow = (id, over = {}) => ({
  kind: "roadmap",
  id,
  url: `https://www.microsoft.com/releasecommunications/api/v2/m365?filter=id+eq+${id}`,
  outcome: "observed-not-reverified",
  observed: observed({
    id,
    title: `Group: ${roadmap.records[id].title}`,
    status: roadmap.records[id].status,
    preview: roadmap.records[id].preview ?? null,
    ga: roadmap.records[id].ga ?? null,
    modified: `${roadmap.records[id].modified}T00:00:00Z`,
    clouds: roadmap.records[id].clouds
      .split(", ")
      .map(c => (c === "Worldwide" ? "Worldwide (Standard Multi-Tenant)" : c)),
    platforms: roadmap.records[id].platforms.split(", "),
    ...over,
  }),
});
const allRows = overrides =>
  Object.keys(roadmap.records).map(id => roadmapRow(id, overrides[id]));
const importText = text =>
  import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);

test("a status change becomes a record fix plus its dependent catalog fix", async () => {
  const rows = allRows({
    503955: { status: "Launched", modified: "2026-12-09T00:12:07Z" },
    551195: { ga: "2027-02", preview: "2026-12" },
  });
  const result = analyzeRoadmap({
    records: roadmap.records,
    items: roadmap.items,
    rows,
    statusMap: roadmapStatus,
    products: rawProducts,
  });
  const changed = result.analyses.filter(a => a.outcome === "changed");
  assert.deepEqual(changed.map(a => a.id).toSorted(), ["503955", "551195"]);
  assert.equal(changed.find(a => a.id === "503955").severity, "high");
  assert.deepEqual(
    result.catalogFixes.map(f => [f.id, f.from, f.to]).toSorted(),
    [
      ["p-copilot-memory-and-personalization", "rolling", "ga"],
      ["p-copilot-memory-and-personalization-controls", "rolling", "ga"],
    ]
  );
  for (const eol of ["\n", "\r\n"]) {
    const built = buildRoadmapPatch({
      roadmapSource: roadmapSource
        .replaceAll("\r\n", "\n")
        .replaceAll("\n", eol),
      indexSource: platform.html,
      recordFixes: result.recordFixes,
      catalogFixes: result.catalogFixes,
    });
    assert.deepEqual(built.skipped, []);
    assert.equal(built.roadmap.includes("\r\n"), eol === "\r\n");
    const patched = (await importText(built.roadmap.replaceAll("\r\n", "\n")))
      .roadmap;
    assert.equal(patched.records["503955"].status, "Launched");
    assert.equal(patched.records["503955"].modified, "2026-12-09");
    assert.equal(patched.records["551195"].ga, "2027-02");
    assert.equal(patched.records["551195"].preview, "2026-12");
    assert.equal(
      patched.records["499153"].status,
      roadmap.records["499153"].status
    );
    const catalog = JSON.parse(
      built.index.match(/id="catalog-data">([\s\S]*?)<\/script>/)[1]
    );
    const statuses = Object.fromEntries(
      catalog.layers.flatMap(l =>
        l.families.flatMap(f => f.products.map(p => [p.id, p.status]))
      )
    );
    assert.equal(statuses["p-copilot-memory-and-personalization"], "ga");
    assert.equal(statuses["p-microsoft-iq"], "development");
  }
});

test("a removed milestone is deleted and an unmatched record is skipped, not forced", () => {
  const built = buildRoadmapPatch({
    roadmapSource,
    indexSource: platform.html,
    recordFixes: [
      { id: "571884", fields: { preview: null } },
      { id: "000000", fields: { status: "Launched" } },
    ],
    catalogFixes: [
      { id: "p-not-in-catalog", from: "ga", to: "preview", record: "1" },
    ],
  });
  assert.equal(built.applied.length, 1);
  assert.equal(built.skipped.length, 2);
  assert.doesNotMatch(
    built.roadmap.slice(
      built.roadmap.indexOf("571884"),
      built.roadmap.indexOf("576851")
    ),
    /preview:/
  );
});

test("an unmapped or missing roadmap status is reported, never patched", () => {
  const rows = allRows({});
  rows[0] = {
    kind: "roadmap",
    id: rows[0].id,
    url: rows[0].url,
    outcome: "failed",
    error: "Unknown roadmap status: Cancelled",
  };
  rows[1] = {
    kind: "roadmap",
    id: rows[1].id,
    url: rows[1].url,
    outcome: "failed",
    error: "Roadmap 1: expected exactly one matching record",
  };
  const result = analyzeRoadmap({
    records: roadmap.records,
    items: roadmap.items,
    rows,
    statusMap: roadmapStatus,
    products: rawProducts,
  });
  assert.equal(result.analyses[0].outcome, "unmapped-status");
  assert.equal(result.analyses[0].diffs[0].to, "Cancelled");
  assert.equal(result.analyses[1].outcome, "missing");
  assert.deepEqual(result.recordFixes, []);
});

// ------------------------------------------------------- judgment step

const excerpts = [
  "Agent Foo is generally available in all clouds.",
  "The memory feature is in public preview.",
];

test("a judgment claim counts only when its quote is on the page and fits the verdict", () => {
  const ok = validateLlmVerdict(
    {
      verdict: "supports",
      quote: "Agent Foo is generally available in all clouds.",
      note: "n",
    },
    { claim: "ga", excerpts }
  );
  assert.equal(ok.verdict, "supports");
  const fabricated = validateLlmVerdict(
    {
      verdict: "supports",
      quote: "Agent Foo reached general availability in 2025.",
      note: "",
    },
    { claim: "ga", excerpts }
  );
  assert.equal(fabricated.verdict, "no-evidence");
  assert.match(fabricated.rejected, /not found verbatim/);
  const wrongFit = validateLlmVerdict(
    {
      verdict: "supports",
      quote: "The memory feature is in public preview.",
      note: "",
    },
    { claim: "ga", excerpts }
  );
  assert.match(wrongFit.rejected, /consistent/);
  const contradicts = validateLlmVerdict(
    {
      verdict: "contradicts",
      quote: "the memory feature is in PUBLIC preview.",
      note: "",
    },
    { claim: "ga", excerpts }
  );
  assert.equal(contradicts.verdict, "contradicts");
  for (const bad of [
    null,
    "text",
    { verdict: "maybe" },
    { verdict: "supports", quote: "" },
  ]) {
    assert.equal(
      validateLlmVerdict(bad, { claim: "ga", excerpts }).verdict,
      "no-evidence"
    );
  }
});

test("text corroboration needs a dedicated page, the product name, and present tense", () => {
  const base = {
    name: "Agent Foo (Premium)",
    claim: "ga",
    pageTitle: "Agent Foo overview",
    match: "dedicated",
    excerpts,
  };
  assert.equal(corroborateByText(base).method, "text-match");
  assert.equal(corroborateByText({ ...base, match: "related" }), null);
  assert.equal(corroborateByText({ ...base, pageTitle: "Other" }), null);
  assert.equal(
    corroborateByText({
      ...base,
      excerpts: ["Agent Foo will be generally available soon."],
    }),
    null
  );
  assert.equal(
    corroborateByText({
      ...base,
      excerpts: [
        "Agent Foo is generally available, but its memory is in preview.",
      ],
    }),
    null
  );
});

test("the judgment runner retries once, counts failures, and honors its limit", async () => {
  let calls = 0;
  const chat = async ({ user }) => {
    calls++;
    const { product } = JSON.parse(user);
    if (product === "B") return null;
    if (product === "A" && calls === 1) return null;
    return { verdict: "supports", quote: excerpts[0], note: "" };
  };
  const item = name => ({ id: name, name, claim: "ga", url: "u", excerpts });
  const { verdicts, stats } = await runLlmChecks({
    items: [item("A"), item("B"), item("C")],
    chat,
    concurrency: 1,
    limit: 2,
  });
  assert.equal(stats.requested, 2);
  assert.equal(stats.failures, 1);
  assert.equal(stats.supports, 1);
  assert.equal(stats.skippedByLimit, 1);
  assert.deepEqual([...verdicts.keys()], ["A"]);
});

// ------------------------------------------------------- categorization

const ctxFor = ({
  rows = {},
  links = {},
  llm = new Map(),
  analyses = new Map(),
}) => ({
  reviews: {
    "p-rev": {
      verdict: "verified",
      status: "ga",
      url: "https://learn.microsoft.com/a",
      checked: "2026-12-02",
      modified: "2026-11-01",
      scope: "s",
    },
    "p-mixed": {
      verdict: "mixed",
      url: "https://learn.microsoft.com/b",
      scope: "Mixed scope.",
    },
  },
  roadmapItems: {
    "p-road": { records: ["1"], statusRecord: "1", note: "n" },
    "p-feature": { records: ["2"], note: "Feature scoped." },
  },
  analyses,
  statusMap: roadmapStatus,
  rowFor: url => rows[url],
  linkFor: url => links[url],
  llm: { enabled: true, verdicts: llm },
});
const docRow = (over = {}) => ({
  kind: "documentation",
  outcome: "observed-not-reverified",
  changes: [],
  observed: {
    modified: "2026-11-01T00:00:00Z",
    availabilityExcerpts: ["is generally available"],
    previewExcerpts: [],
  },
  ...over,
});
const product = (id, status) => ({ id, name: id, layer: "l1", status });
const cat = (id, status, ctx) => categorizeItem(product(id, status), ctx);

test("an item is verified only by a source that was read this run", () => {
  const url = "https://learn.microsoft.com/a";
  const verified = cat("p-rev", "ga", ctxFor({ rows: { [url]: docRow() } }));
  assert.equal(verified.category, "verified");

  const updated = cat(
    "p-rev",
    "ga",
    ctxFor({
      rows: {
        [url]: docRow({ outcome: "changed-review-required", changes: ["x"] }),
      },
    })
  );
  assert.deepEqual([updated.category, updated.severity], ["changed", "medium"]);

  const wording = cat(
    "p-rev",
    "ga",
    ctxFor({
      rows: {
        [url]: docRow({
          observed: {
            modified: null,
            availabilityExcerpts: [],
            previewExcerpts: ["preview"],
          },
        }),
      },
    })
  );
  assert.equal(wording.reasonCode, "source-wording-gone");

  const broken = cat(
    "p-rev",
    "ga",
    ctxFor({
      rows: {
        [url]: {
          kind: "documentation",
          outcome: "failed",
          error: "Source HTTP 404: x",
        },
      },
    })
  );
  assert.equal(broken.category, "broken");

  const flaky = cat(
    "p-rev",
    "ga",
    ctxFor({
      rows: {
        [url]: {
          kind: "documentation",
          outcome: "failed",
          error: "Source HTTP 503: x",
        },
      },
    })
  );
  assert.equal(flaky.category, "unverified");

  const moved = cat(
    "p-rev",
    "ga",
    ctxFor({
      rows: {
        [url]: {
          kind: "documentation",
          outcome: "failed",
          error: "fetch failed",
        },
      },
      links: {
        [url]: {
          outcome: "moved",
          finalUrl: "https://learn.microsoft.com/c",
          issues: [{ detail: "301" }],
        },
      },
    })
  );
  assert.equal(moved.category, "changed");

  const azure = cat(
    "p-rev",
    "ga",
    ctxFor({
      rows: {
        [url]: {
          kind: "azure",
          id: "1",
          outcome: "observed-not-reverified",
          observed: { status: "In preview", modified: "m" },
        },
      },
    })
  );
  assert.deepEqual([azure.category, azure.severity], ["changed", "high"]);
});

test("roadmap-backed, scoped, and unmapped entries are categorized honestly", () => {
  const live = status =>
    new Map([
      ["1", { outcome: "unchanged", observed: { status, modified: "m" } }],
    ]);
  assert.equal(
    cat("p-road", "rolling", ctxFor({ analyses: live("Rolling out") }))
      .category,
    "verified"
  );
  const stale = cat(
    "p-road",
    "rolling",
    ctxFor({ analyses: live("Launched") })
  );
  assert.deepEqual([stale.category, stale.severity], ["changed", "high"]);
  assert.match(stale.proposal, /ga/);
  assert.equal(
    cat("p-feature", "ga", ctxFor({})).reasonCode,
    "scoped-evidence-only"
  );
  assert.equal(
    cat("p-mixed", "nostatus", ctxFor({})).reasonCode,
    "no-lifecycle-claim"
  );
  assert.equal(
    cat("p-mixed", "ga", ctxFor({})).reasonCode,
    "scoped-evidence-only"
  );
  assert.equal(cat("p-unknown", "ga", ctxFor({})).category, "unverified");

  const llm = new Map([
    ["p-a", { verdict: "supports", quote: "q", url: "u" }],
    ["p-b", { verdict: "contradicts", quote: "q", url: "u" }],
    [
      "p-c",
      { verdict: "supports", quote: "q", url: "u", method: "text-match" },
    ],
  ]);
  assert.equal(cat("p-a", "ga", ctxFor({ llm })).category, "corroborated");
  assert.equal(cat("p-c", "ga", ctxFor({ llm })).method, "text-match");
  const contradiction = cat("p-b", "ga", ctxFor({ llm }));
  assert.deepEqual(
    [contradiction.category, contradiction.method],
    ["changed", "llm-grounded"]
  );
});

// ------------------------------------------------------------ end to end

const monthName = ym =>
  new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(
    new Date(`${ym}-01T00:00:00Z`)
  );
function feedPayload(id, over = {}) {
  const record = {
    ...(roadmap.records[id] ?? {
      title: "Feature link",
      status: "Launched",
      ga: "2026-01",
      modified: "2026-01-01",
      clouds: "Worldwide",
      platforms: "Web",
    }),
    ...over,
  };
  const rings = [];
  const availabilities = [];
  for (const [ring, ym] of [
    ["Preview", record.preview],
    ["General Availability", record.ga],
  ]) {
    if (!ym) continue;
    rings.push(ring);
    availabilities.push({
      ring,
      year: Number(ym.slice(0, 4)),
      month: monthName(ym),
    });
  }
  return {
    value: [
      {
        id: Number(id),
        title: `Group: ${record.title}`,
        description: "Description of the feature.",
        status: record.status,
        modified: `${record.modified}T00:00:00Z`,
        cloudInstances: record.clouds
          .split(", ")
          .map(c =>
            c === "Worldwide" ? "Worldwide (Standard Multi-Tenant)" : c
          ),
        platforms: record.platforms.split(", "),
        releaseRings: rings,
        previewAvailabilityDate: record.preview ?? null,
        generalAvailabilityDate: record.ga ?? null,
        availabilities,
      },
    ],
  };
}
const ARTICLE = `Everything described on this page is generally available to customers and documented here. ${"Detailed guidance paragraph. ".repeat(12)}`;
function fakeFeeds({ drift = {}, status = 200 } = {}) {
  return async (target, options = {}) => {
    const url = new URL(target);
    if (status !== 200) return new Response("", { status });
    const json = body =>
      new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
      });
    if (url.pathname.endsWith("/api/v2/m365")) {
      const filter = url.searchParams.get("filter") ?? "";
      const id = /id eq (\d+)/.exec(filter)?.[1];
      return id ? json(feedPayload(id, drift[id])) : json({ value: [] });
    }
    if (url.pathname.endsWith("/api/v2/azure")) {
      return json({
        value: [
          {
            id: url.searchParams.get("filter").match(/'(\d+)'/)[1],
            title: "Update",
            description: "d",
            status: "Launched",
            modified: "2026-03-01T00:00:00Z",
            products: ["Azure"],
            previewAvailabilityDate: "2026-01",
            privatePreviewAvailabilityDate: null,
            generalAvailabilityDate: "2026-03",
            availabilities: [
              { ring: "Preview", year: 2026, month: "January" },
              { ring: "General Availability", year: 2026, month: "March" },
            ],
          },
        ].map(r => ({ ...r, id: Number(r.id) })),
      });
    }
    if (url.pathname === "/changelog/feed/") {
      return new Response(
        `<rss><channel><item><title>New Copilot thing</title><link>https://blog.github.com/changelog/2026-12-10-x/</link><pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate><category>copilot</category></item><item><title>Old Copilot thing</title><link>https://blog.github.com/changelog/old/</link><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item></channel></rss>`,
        { headers: { "content-type": "application/rss+xml" } }
      );
    }
    return respond(
      `<html><head><title>Doc</title></head><main><h1>Doc</h1><p>${ARTICLE}</p><p>Some features are in preview.</p></main></html>`
    );
  };
}
const now = new Date("2026-12-02T12:00:00Z");
const sources = { roadmapSource, indexSource: platform.html };

async function baselineFor(fetcher) {
  const refresh = await refreshEvidence(fetcher);
  return Object.fromEntries(
    refresh.results
      .filter(r => r.observed)
      .map(r => [r.url, fingerprint(JSON.stringify(r.observed))])
  );
}

test("a clean run verifies against the feeds and reports honest buckets", async () => {
  const fetcher = fakeFeeds();
  const { report, patch } = await verifyPlatform({
    platform,
    sources,
    fetcher,
    baseline: await baselineFor(fetcher),
    now,
    sleep: noSleep,
  });
  const s = report.summary.items;
  assert.equal(s.total, 288);
  assert.equal(
    s.verified + s.corroborated + s.changed + s.broken + s.unverified,
    288
  );
  assert.ok(s.verified > 0);
  assert.ok(s.unverified > s.verified, "most entries have no exact source");
  assert.equal(report.findings.filter(f => f.check === "roadmap").length, 0);
  assert.equal(patch.files, null);
  assert.equal(report.upstream.changelog.length, 1);
  assert.match(renderMarkdown(report), /Unverified items/);
  assert.match(renderMarkdown(report), /cannot prove/);
});

test("feed drift produces cited findings and a patch that loads", async () => {
  const fetcher = fakeFeeds({
    drift: { 503955: { status: "Launched", modified: "2026-12-09" } },
  });
  const { report, patch } = await verifyPlatform({
    platform,
    sources,
    fetcher,
    baseline: await baselineFor(fakeFeeds()),
    now,
    sleep: noSleep,
  });
  const record = report.findings.find(f => f.key === "roadmap:503955");
  assert.equal(record.severity, "high");
  assert.match(record.sources[0].evidence, /Rolling out -> Launched/);
  assert.match(record.sources[0].url, /roadmap\?id=503955$/);
  const label = report.findings.find(
    f =>
      f.key ===
      "item:p-copilot-memory-and-personalization:roadmap-status-differs"
  );
  assert.equal(label.severity, "high");
  assert.equal(patch.summary.applied.length, 3);
  assert.equal(patch.summary.reviewNotes.length > 0, true);
  assert.ok(report.findings.some(isActionable));
});

test("source failures never become verified", async () => {
  const { report } = await verifyPlatform({
    platform,
    sources,
    fetcher: fakeFeeds({ status: 503 }),
    now,
    sleep: noSleep,
    scanUpstreamActivity: false,
  });
  assert.equal(report.summary.items.verified, 0);
  assert.equal(report.summary.items.corroborated, 0);
  assert.ok(report.summary.items.unverified > 200);
  assert.ok(report.summary.links.unreachable > 0);
  assert.equal(report.summary.links.ok, 0);
});

test("the judgment step runs only on entries nothing deterministic settled", async () => {
  const fetcher = fakeFeeds();
  const asked = [];
  const { report } = await verifyPlatform({
    platform,
    sources,
    fetcher,
    baseline: await baselineFor(fetcher),
    now,
    sleep: noSleep,
    chat: async ({ user }) => {
      const request = JSON.parse(user);
      asked.push(request.product);
      return {
        verdict: "supports",
        quote: request.excerpts[0],
        note: "ok",
      };
    },
  });
  assert.ok(asked.length > 0);
  assert.equal(report.llm.enabled, true);
  assert.ok(report.summary.items.corroborated > 0);
  const judged = report.items.find(i => i.method === "llm-grounded");
  assert.ok(judged.sources[0].evidence.length > 0);
  const settled = new Set(
    report.items
      .filter(i => releaseReviews[i.id] || roadmap.items[i.id])
      .map(i => i.name)
  );
  assert.ok(settled.size > 0);
  assert.ok(asked.every(name => !settled.has(name)));
});

test("baseline drift and feed parsing are mechanical", () => {
  const rows = [
    { url: "a", observed: { x: 1 } },
    { url: "b", observed: { x: 2 } },
    { url: "c", observed: { x: 3 } },
  ];
  applyBaseline(rows, {
    a: fingerprint(JSON.stringify({ x: 1 })),
    b: "stale",
  });
  assert.deepEqual(
    rows.map(r => r.outcome),
    [undefined, "changed-review-required", "unreviewed-source"]
  );
  const [entry] = parseChangelogFeed(
    `<item><title><![CDATA[A &amp; B Copilot]]></title><link>https://x/y</link><pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate><category>copilot</category></item>`
  );
  assert.equal(entry.published, "2026-12-10");
  assert.equal(entry.title, "A & B Copilot");
});

// -------------------------------------------------------------- rendering

test("untrusted evidence is escaped and tracker bodies stay under the GitHub limit", async () => {
  const fetcher = fakeFeeds();
  const { report } = await verifyPlatform({
    platform,
    sources,
    fetcher,
    baseline: {},
    now,
    sleep: noSleep,
  });
  report.findings = Array.from({ length: 600 }, (_, i) => ({
    key: `x${i}`,
    check: "link",
    category: "changed",
    severity: "medium",
    subject: "s",
    title: `Finding ${i}`,
    sources: [
      {
        url: "https://learn.microsoft.com/a",
        evidence: `@octocat see #1 | <b>bold</b> \`tick\` ${"x".repeat(400)}`,
      },
    ],
  }));
  for (const kind of ["pr", "issue"]) {
    const body = renderTrackerBody(report, { kind });
    assert.ok(body.length <= 60000, `${kind} body is ${body.length}`);
    assert.ok(body.endsWith("<!-- copilot-platform-accuracy -->"));
  }
  const markdown = renderMarkdown(report, { maxRows: 3 });
  const row = markdown.split("\n").find(line => line.includes("Finding 0"));
  assert.match(row, /`@octocat see #1 \\\| <b>bold<\/b> 'tick' x+…`/);
  assert.match(markdown, /597 more in the full report artifact/);
});

// ------------------------------------------------------------ publication

function fakeRun({
  prs = [],
  issues = [],
  humanAuthors = [],
  prCreateFails = false,
  lsRemoteCode = 2,
}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([cmd, ...args]);
    const key = [cmd, args[0], args[1]].join(" ");
    const ok = (stdout = "") => ({ code: 0, stdout, stderr: "" });
    if (key === "gh pr list") return ok(JSON.stringify(prs));
    if (key === "gh issue list") return ok(JSON.stringify(issues));
    if (key === "gh label create") return ok();
    if (cmd === "git" && args[0] === "ls-remote") {
      return {
        code: lsRemoteCode,
        stdout: "",
        stderr: lsRemoteCode > 2 ? "fatal: unable to access origin" : "",
      };
    }
    if (key === "gh pr create") {
      return prCreateFails
        ? {
            code: 1,
            stdout: "",
            stderr: "GitHub Actions is not permitted to create pull requests",
          }
        : ok("https://github.com/o/r/pull/9\n");
    }
    if (key === "gh issue create")
      return ok("https://github.com/o/r/issues/5\n");
    if (cmd === "git" && args.includes("log"))
      return ok(humanAuthors.join("\n"));
    return ok();
  };
  return { run, calls };
}
const bodies = { pr: "pr.md", issue: "issue.md" };
const verbs = calls => calls.map(c => c.slice(0, 3).join(" "));

test("publication creates one draft PR, never merges, never pushes the default branch", async () => {
  const { run, calls } = fakeRun({});
  const result = await publish({
    run,
    bodies,
    patchFile: "p.patch",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(result.action, "create-pr");
  assert.ok(calls.some(c => c.includes("--draft")));
  const push = calls.find(c => c[0] === "git" && c.includes("push"));
  assert.deepEqual(push.slice(-3), ["--force-with-lease", "origin", BRANCH]);
  assert.ok(!calls.some(c => c.includes("merge") || c.includes("--admin")));
  assert.ok(
    !calls.some(c => c[0] === "git" && c.includes("push") && c.includes("main"))
  );
});

test("an open tracker is updated, not duplicated", async () => {
  const withPr = fakeRun({
    prs: [
      {
        number: 7,
        url: "https://github.com/o/r/pull/7",
        isCrossRepository: false,
      },
    ],
  });
  const updated = await publish({
    run: withPr.run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(updated.action, "update-pr");
  assert.ok(!verbs(withPr.calls).includes("gh pr create"));
  assert.ok(verbs(withPr.calls).includes("gh pr edit"));

  const withIssue = fakeRun({
    issues: [
      { number: 5, title: ISSUE_TITLE, url: "https://github.com/o/r/issues/5" },
    ],
  });
  const issue = await publish({
    run: withIssue.run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: false,
  });
  assert.equal(issue.action, "update-issue");
  assert.ok(!verbs(withIssue.calls).includes("gh issue create"));

  const quiet = await publish({
    run: fakeRun({}).run,
    bodies,
    patchFile: "p",
    actionable: false,
    hasPatch: false,
  });
  assert.equal(quiet.action, "none");
  assert.equal(
    planPublication({
      actionable: true,
      hasPatch: false,
      openPr: null,
      openIssue: null,
    }).action,
    "create-issue"
  );
});

test("a person's commits on the bot branch are never overwritten", async () => {
  const { run, calls } = fakeRun({
    prs: [{ number: 7, url: "u", isCrossRepository: false }],
    humanAuthors: [BOT_EMAIL, "person@example.com"],
    lsRemoteCode: 0,
  });
  const result = await publish({
    run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(result.action, "update-pr");
  assert.ok(!calls.some(c => c[0] === "git" && c.includes("push")));
  assert.match(result.notes[0], /not overwritten/);
});

test("when a PR is not possible the report falls back to one issue; dry runs change nothing", async () => {
  const { run } = fakeRun({ prCreateFails: true });
  const fallback = await publish({
    run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(fallback.action, "create-issue");
  assert.match(fallback.notes[0], /not possible/);

  const dry = fakeRun({});
  const result = await publish({
    run: dry.run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
    dryRun: true,
  });
  assert.equal(result.action, "create-pr");
  assert.ok(
    dry.calls.every(c => ["list"].includes(c[2])),
    "only read-only commands ran"
  );
});

// ------------------------------------------------------------------- gate

test("the patch gate rejects files that do not load and names tests that pin old values", async () => {
  assert.deepEqual(
    failingTestNames(
      "✔ ok (1ms)\n✖ pins the old status (2.5ms)\n✖ pins the old status (2.5ms)\n"
    ),
    ["pins the old status"]
  );
  const broken = await gatePatch({
    repoRoot,
    files: { roadmap: "export const nope = {", index: platform.html },
  });
  assert.equal(broken.ok, false);
  assert.match(broken.rejected, /do not load/);

  const eol = roadmapSource.includes("\r\n") ? "\r\n" : "\n";
  const edited = roadmapSource.replace(
    `modified: "2026-09-09",${eol}`,
    `modified: "2026-09-10",${eol}`
  );
  assert.notEqual(edited, roadmapSource);
  const passing = await gatePatch({
    repoRoot,
    files: { roadmap: edited, index: platform.html },
  });
  assert.equal(passing.ok, true);
  assert.equal(passing.testsPassed, true);
  assert.match(passing.patch, /\+\s+modified: "2026-09-10"/);

  const pinned = await gatePatch({
    repoRoot,
    files: {
      roadmap: roadmapSource.replace(/ga: "2026-11",/, 'ga: "2027-02",'),
      index: platform.html,
    },
  });
  assert.equal(pinned.testsPassed, false);
  assert.ok(pinned.failingTests.length >= 1);
});

// ------------------------------------------------- review regressions

test("a page body that fails mid-read becomes one unreachable row, not a crash", async () => {
  const failing = () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("<html><main>"));
          controller.error(new Error("terminated"));
        },
      }),
      { status: 200, headers: { "content-type": "text/html" } }
    );
  const rows = await checkLinks(
    ["https://learn.microsoft.com/a", "https://learn.microsoft.com/b"],
    {
      fetcher: async url =>
        url.endsWith("/a") ? failing() : respond(html("<p>ok</p>")),
      sleep: noSleep,
    }
  );
  assert.deepEqual(
    rows.map(row => row.outcome),
    ["unreachable", "ok"]
  );
  assert.match(rows[0].issues[0].detail, /could not be read/);
});

test("excerpts are whole words and stop before the page footer", () => {
  const long = `Foo Agent ${"is a very long descriptive clause ".repeat(20)}and is generally available in every cloud ${"with trailing words ".repeat(20)}end.`;
  const [excerpt] = lifecycleExcerpts(long);
  assert.ok(excerpt.startsWith("… ") && excerpt.endsWith(" …"));
  const inner = excerpt.replace(/^… /, "").replace(/ …$/, "");
  const at = long.indexOf(inner);
  assert.ok(at > 0);
  assert.equal(long[at - 1], " ");
  assert.ok(
    at + inner.length === long.length || long[at + inner.length] === " "
  );

  const evidence = extractPageEvidence(
    `<main><h1>Foo</h1><p>${"Intro text. ".repeat(30)}Foo Agent is in preview.</p><h2>Feedback</h2><p>Was this page helpful? Foo Agent general availability overview links.</p></main>`
  );
  assert.equal(evidence.excerpts.length, 1);
  assert.doesNotMatch(evidence.excerpts[0], /helpful|links/);
});

test("negated, future, partial, and footer sentences never corroborate a label", () => {
  const base = {
    name: "Foo Agent",
    claim: "ga",
    pageTitle: "Foo Agent overview",
    match: "dedicated",
  };
  for (const sentence of [
    "Foo Agent isn't generally available yet.",
    "Foo Agent is not generally available.",
    "Foo Agent will be generally available next year.",
    "… Foo Agent is generally available in all clouds. Related …",
    "Foo Agent product map Foo Agent general availability overview Feedback links",
  ]) {
    assert.equal(
      corroborateByText({ ...base, excerpts: [sentence] }),
      null,
      sentence
    );
  }
  assert.equal(
    corroborateByText({
      ...base,
      claim: "preview",
      excerpts: ["Foo Agent is no longer in preview."],
    }),
    null
  );
  assert.ok(
    corroborateByText({
      ...base,
      excerpts: ["Foo Agent is generally available in all clouds."],
    })
  );
  const negated = ["Foo Agent isn't generally available yet."];
  const reply = validateLlmVerdict(
    { verdict: "supports", quote: negated[0], note: "" },
    { claim: "ga", excerpts: negated }
  );
  assert.equal(reply.verdict, "no-evidence");
  assert.match(reply.rejected, /negated/);
  const denied = validateLlmVerdict(
    { verdict: "contradicts", quote: negated[0], note: "" },
    { claim: "ga", excerpts: negated }
  );
  assert.equal(denied.verdict, "contradicts");
});

test("a judgment call that throws is a failure, not a crash", async () => {
  const { stats } = await runLlmChecks({
    items: [{ id: "x", name: "X", claim: "ga", url: "u", excerpts }],
    chat: async () => {
      throw new Error("boom");
    },
  });
  assert.equal(stats.failures, 1);
});

test("an Azure Updates record that regresses is never verified", () => {
  const url = "https://learn.microsoft.com/a";
  for (const status of ["In development", "In preview", "Something new"]) {
    const result = cat(
      "p-rev",
      "ga",
      ctxFor({
        rows: {
          [url]: {
            kind: "azure",
            id: "1",
            outcome: "observed-not-reverified",
            observed: { status, modified: "m" },
          },
        },
      })
    );
    assert.deepEqual([result.category, result.severity], ["changed", "high"]);
  }
});

test("untrusted text cannot mention, link, or autolink from tables", () => {
  const table = renderTable(
    [
      {
        severity: "high",
        check: "link",
        title:
          "@octocat [click](https://evil.example) #1 https://evil.example/x",
        proposal: "@octocat see https://evil.example/y",
        sources: [{ url: "https://learn.microsoft.com/a_(b)", evidence: "e" }],
      },
    ],
    5
  );
  assert.doesNotMatch(table, /(?<!\\)@octocat/);
  assert.doesNotMatch(table, /\]\(https?:\/\/evil/);
  assert.doesNotMatch(table, /https?:\/\/evil/);
  assert.match(
    table,
    /\[source\]\(https:\/\/learn\.microsoft\.com\/a_%28b%29\)/
  );
});

test("feed values that are not plain data are not echoed into the report", async () => {
  const base = fakeFeeds();
  const fetcher = async (target, options) => {
    const url = new URL(target);
    if (
      url.pathname.endsWith("/api/v2/m365") &&
      url.searchParams.has("$filter")
    ) {
      return new Response(
        JSON.stringify({
          value: [
            {
              id: 900001,
              title: "Odd",
              status: "@octocat [x](https://evil.example)",
              modified: "<img src=x>",
            },
            {
              id: "12;DROP",
              title: "Skipped",
              status: "Launched",
              modified: "2026-12-10T00:00:00Z",
            },
            {
              id: 900002,
              title: "Fine",
              status: "Launched",
              modified: "2026-12-10T00:00:00Z",
            },
          ],
        }),
        { headers: { "content-type": "application/json" } }
      );
    }
    return base(target, options);
  };
  const { report } = await verifyPlatform({
    platform,
    sources,
    fetcher,
    baseline: {},
    now,
    sleep: noSleep,
  });
  assert.deepEqual(
    report.upstream.roadmap.map(r => [r.id, r.status, r.modified]),
    [
      ["900001", "unrecognized", "unknown date"],
      ["900002", "Launched", "2026-12-10"],
    ]
  );
});

test("a fork's pull request with the same branch name is never taken for ours", async () => {
  const { run, calls } = fakeRun({
    prs: [
      {
        number: 3,
        url: "https://github.com/o/r/pull/3",
        isCrossRepository: true,
      },
    ],
  });
  const result = await publish({
    run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(result.action, "create-pr");
  assert.ok(!verbs(calls).includes("gh pr edit"));
});

test("an unreadable remote is never read as 'no commits from a person'", async () => {
  const pushed = calls => calls.some(c => c[0] === "git" && c.includes("push"));
  const update = fakeRun({
    prs: [{ number: 7, url: "u", isCrossRepository: false }],
    lsRemoteCode: 128,
  });
  const updated = await publish({
    run: update.run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(updated.action, "update-pr");
  assert.ok(!pushed(update.calls));
  assert.match(updated.notes[0], /not updated/);

  const create = fakeRun({ lsRemoteCode: 128 });
  const fallback = await publish({
    run: create.run,
    bodies,
    patchFile: "p",
    actionable: true,
    hasPatch: true,
  });
  assert.equal(fallback.action, "create-issue");
  assert.ok(!pushed(create.calls));
});
// --------------------------------------------------------------- workflow

test("the workflow keeps write access in the publish job and guards main", async () => {
  const text = (
    await readFile(
      new URL(
        "../.github/workflows/verify-copilot-platform.yml",
        import.meta.url
      ),
      "utf8"
    )
  ).replaceAll("\r\n", "\n");
  const verifyAt = text.indexOf("\n  verify:\n");
  const publishAt = text.indexOf("\n  publish:\n");
  assert.ok(verifyAt > 0 && publishAt > verifyAt);
  const top = text.slice(0, verifyAt);
  const verify = text.slice(verifyAt, publishAt);
  const publish = text.slice(publishAt);

  assert.match(top, /cron: "\d+ \d+ \* \* \d"/);
  assert.match(top, /workflow_dispatch:/);
  assert.match(top, /\npermissions:\n {2}contents: read\n/);
  assert.doesNotMatch(text, /pull_request_target/);

  assert.match(verify, /id-token: write/);
  assert.doesNotMatch(verify, /(?:contents|pull-requests|issues): write/);
  assert.match(verify, /github\.ref == 'refs\/heads\/main'/);
  assert.match(verify, /persist-credentials: false/);

  for (const scope of ["contents", "pull-requests", "issues"]) {
    assert.match(publish, new RegExp(`${scope}: write`));
  }
  assert.doesNotMatch(publish, /id-token/);
  assert.match(publish, /github\.ref == 'refs\/heads\/main'/);
  assert.match(publish, /dry_run != 'true'/);
  assert.doesNotMatch(text, /\bpr merge\b|--admin|--auto/);
  assert.doesNotMatch(text, /git push/);
});
