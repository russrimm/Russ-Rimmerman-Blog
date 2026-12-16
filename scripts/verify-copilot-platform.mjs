#!/usr/bin/env node
// Weekly accuracy verification of /copilot-agentic-platform/.
//
//   node scripts/verify-copilot-platform.mjs [--out verify-output] [--no-llm]
//
// Reads official sources only (Microsoft 365 Roadmap and Azure Updates feeds,
// Microsoft Learn, GitHub changelog and docs). It never edits the repository:
// it writes a report, a tracker body, and, when the official feeds disagree
// with the embedded roadmap data, a proposed patch that has already passed the
// repository's existing data tests. See "Weekly accuracy check" in README.md.

import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readPlatform } from "./copilot-lifecycle.mjs";
import { gatePatch, runDataTests } from "./lib/platform-gate.mjs";
import {
  isActionable,
  renderMarkdown,
  renderTrackerBody,
} from "./lib/platform-report.mjs";
import { verifyPlatform } from "./lib/platform-verify.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HELP = `Usage: node scripts/verify-copilot-platform.mjs [options]

  --out <dir>          Output directory (default: verify-output)
  --no-llm             Skip the Azure OpenAI judgment step
  --llm-limit <n>      Judge at most n entries (default: all eligible)
  --skip-tests         Do not run the existing data tests
  --skip-links         Do not check external links
  --skip-upstream      Do not scan for newer upstream activity
  --concurrency <n>    Parallel requests (default: 6)
  --fail-on-findings   Exit 1 when medium or high findings exist
`;

function parseArgs(argv) {
  const options = { out: "verify-output", concurrency: 6, llmLimit: Infinity };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === "--out") options.out = value();
    else if (arg === "--no-llm") options.noLlm = true;
    else if (arg === "--llm-limit") options.llmLimit = Number(value());
    else if (arg === "--skip-tests") options.skipTests = true;
    else if (arg === "--skip-links") options.skipLinks = true;
    else if (arg === "--skip-upstream") options.skipUpstream = true;
    else if (arg === "--concurrency") options.concurrency = Number(value());
    else if (arg === "--fail-on-findings") options.failOnFindings = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`Unknown option: ${arg}\n\n${HELP}`);
  }
  if (!Number.isFinite(options.concurrency) || options.concurrency < 1) {
    throw new Error("--concurrency must be a positive number");
  }
  if (Number.isNaN(options.llmLimit) || options.llmLimit < 0) {
    throw new Error("--llm-limit must be a non-negative number");
  }
  return options;
}

// Azure OpenAI with Microsoft Entra ID, the same pattern as the hero and figure
// generators. Anything missing turns the judgment step off with a stated
// reason; it never fails the run.
async function configureLlm(disabled) {
  if (disabled) return { chat: null, reason: "disabled with --no-llm" };
  const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
  const chatDeployment = process.env.AZURE_OPENAI_CHAT_DEPLOYMENT;
  if (!endpoint || !chatDeployment) {
    return {
      chat: null,
      reason:
        "AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_CHAT_DEPLOYMENT are not set",
    };
  }
  try {
    const { DefaultAzureCredential } = await import("@azure/identity");
    await new DefaultAzureCredential().getToken(
      "https://cognitiveservices.azure.com/.default"
    );
    const { requestChatJson, DEFAULT_API_VERSION } =
      await import("./lib/azure-openai.mjs");
    const cfg = {
      endpoint,
      chatDeployment,
      apiVersion: process.env.AZURE_OPENAI_API_VERSION || DEFAULT_API_VERSION,
    };
    return {
      chat: ({ system, user }) =>
        requestChatJson({ cfg, system, user, temperature: 0, maxTokens: 2000 }),
      reason: null,
    };
  } catch (error) {
    return {
      chat: null,
      reason: `no Azure credential available (${String(error.message).split("\n")[0]})`,
    };
  }
}

// Format roadmap.js only, and only when the checked-in file is already
// Prettier-stable, so the patch never carries formatting noise.
async function roadmapFormatter() {
  const identity = async text => text;
  try {
    const prettier = await import("prettier");
    const filepath = join(
      repoRoot,
      "public/copilot-agentic-platform/roadmap.js"
    );
    const config = (await prettier.resolveConfig(filepath)) ?? {};
    const original = await readFile(filepath, "utf8");
    const stable = await prettier.format(original, { ...config, filepath });
    return stable === original
      ? text => prettier.format(text, { ...config, filepath })
      : identity;
  } catch {
    return identity;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(HELP);
    return;
  }
  const out = resolve(options.out);
  await mkdir(out, { recursive: true });
  const log = message => console.error(`[verify] ${message}`);

  const platform = await readPlatform();
  const baseline = JSON.parse(
    await readFile(
      join(repoRoot, "scripts/fixtures/copilot-lifecycle-sources.json"),
      "utf8"
    )
  );
  const roadmapSource = await readFile(
    join(repoRoot, "public/copilot-agentic-platform/roadmap.js"),
    "utf8"
  );
  const { chat, reason } = await configureLlm(options.noLlm);
  const server = process.env.GITHUB_SERVER_URL;
  const runUrl =
    server && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${server}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : null;

  const { report, patch } = await verifyPlatform({
    platform,
    sources: { roadmapSource, indexSource: platform.html },
    baseline,
    chat,
    llmDisabledReason: reason,
    llmLimit: options.llmLimit,
    runTests: options.skipTests ? null : async () => runDataTests(repoRoot),
    concurrency: options.concurrency,
    checkExternalLinks: !options.skipLinks,
    scanUpstreamActivity: !options.skipUpstream,
    commit: process.env.GITHUB_SHA ?? null,
    runUrl,
    log,
  });

  let patchText = null;
  if (patch.files) {
    log("Testing the proposed patch against the existing data tests");
    let gate;
    try {
      gate = await gatePatch({
        repoRoot,
        files: patch.files,
        format: await roadmapFormatter(),
      });
    } catch (error) {
      // The report is more valuable than the patch; never lose it to a gate error.
      gate = {
        ok: false,
        rejected: `The patch could not be tested: ${error.message}`,
      };
    }
    if (gate.ok) {
      patchText = gate.patch;
      patch.summary.testsPassed = gate.testsPassed;
      patch.summary.failingTests = gate.failingTests;
    } else {
      patch.summary.rejected = gate.rejected ?? "The patch changed no files.";
      patch.summary.applied = [];
    }
  }

  const actionable = report.findings.some(isActionable);
  const hasPatch = Boolean(patchText);
  await writeFile(
    join(out, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`
  );
  await writeFile(join(out, "report.md"), `${renderMarkdown(report)}\n`);
  await writeFile(
    join(out, "pr-body.md"),
    renderTrackerBody(report, { kind: "pr" })
  );
  await writeFile(
    join(out, "issue-body.md"),
    renderTrackerBody(report, { kind: "issue" })
  );
  if (hasPatch) await writeFile(join(out, "proposed.patch"), patchText);
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(
      process.env.GITHUB_OUTPUT,
      `actionable=${actionable}\nhas_patch=${hasPatch}\n`
    );
  }

  const s = report.summary;
  console.log(
    `Chart items ${s.items.total}: verified ${s.items.verified}, corroborated ${s.items.corroborated}, changed ${s.items.changed}, broken ${s.items.broken}, unverified ${s.items.unverified}.`
  );
  console.log(
    `Findings: ${JSON.stringify(s.findings)}; actionable ${s.actionable}; proposed patch ${hasPatch ? "yes" : "no"}.`
  );
  console.log(`Report written to ${out}`);
  if (options.failOnFindings && actionable) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 2;
});
