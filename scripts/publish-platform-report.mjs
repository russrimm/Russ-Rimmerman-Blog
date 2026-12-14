#!/usr/bin/env node
// Opens or updates the single tracking pull request (or issue) for the weekly
// Copilot platform verification. Run by the `publish` job of
// .github/workflows/verify-copilot-platform.yml with GH_TOKEN set.
//
//   node scripts/publish-platform-report.mjs --dir verify-output [--dry-run]

import { access, appendFile, readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { publish } from "./lib/platform-publish.mjs";

const run = (cmd, args, { input } = {}) =>
  new Promise(done => {
    const child = execFile(
      cmd,
      args,
      { maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) =>
        done({ code: error ? (error.code ?? 1) : 0, stdout, stderr })
    );
    if (input) child.stdin.end(input);
  });

async function main() {
  const args = process.argv.slice(2);
  const option = name => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
  };
  const dir = resolve(option("--dir") ?? "verify-output");
  const dryRun = args.includes("--dry-run");
  const report = JSON.parse(await readFile(join(dir, "report.json"), "utf8"));
  const patchFile = join(dir, "proposed.patch");
  const hasPatch = await access(patchFile).then(
    () => true,
    () => false
  );
  const actionable = report.summary.actionable > 0;
  const result = await publish({
    run,
    base: process.env.GITHUB_BASE_BRANCH || "main",
    bodies: { pr: join(dir, "pr-body.md"), issue: join(dir, "issue-body.md") },
    patchFile,
    actionable,
    hasPatch,
    dryRun,
    log: message => console.error(`[publish] ${message}`),
  });
  const lines = [
    `Publication: **${result.action}**${result.url ? ` ${result.url}` : ""}`,
    ...result.notes.map(note => `- ${note}`),
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      `\n${lines.join("\n")}\n`
    );
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
