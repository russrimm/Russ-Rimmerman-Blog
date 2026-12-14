// Proves a proposed patch before anyone sees it: applies the corrected files to
// a throwaway copy of the data modules, checks that they still load, runs the
// repository's existing data tests there, and then produces the diff. A patch
// that does not load is rejected. A patch that only trips tests pinning the
// previous snapshot values is proposed with those tests named.

import { execFileSync, spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const DATA_TESTS = [
  "scripts/copilot-releases.test.mjs",
  "scripts/copilot-lifecycle.test.mjs",
  "scripts/copilot-roadmap.test.mjs",
];

export function runDataTests(cwd) {
  // Inside `node --test`, NODE_TEST_CONTEXT makes a nested runner skip its
  // tests and report success. Clear it so the tests really run.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ["--test", ...DATA_TESTS], {
    cwd,
    env,
    encoding: "utf8",
    timeout: 5 * 60 * 1000,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return {
    ran: true,
    passed: result.status === 0,
    output: output.slice(-4000),
  };
}

const git = (cwd, args) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=verifier",
      "-c",
      "user.email=verifier@example.invalid",
      "-c",
      "core.autocrlf=false",
      "-c",
      "core.safecrlf=false",
      ...args,
    ],
    { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );

export async function gatePatch({
  repoRoot,
  files,
  format = async text => text,
}) {
  const dir = await mkdtemp(join(tmpdir(), "platform-gate-"));
  try {
    await cp(join(repoRoot, "scripts"), join(dir, "scripts"), {
      recursive: true,
    });
    await cp(
      join(repoRoot, "public", "copilot-agentic-platform"),
      join(dir, "public", "copilot-agentic-platform"),
      { recursive: true }
    );
    await cp(join(repoRoot, "package.json"), join(dir, "package.json"));
    git(dir, ["init", "-q"]);
    git(dir, ["add", "-A"]);
    git(dir, ["commit", "-q", "-m", "base"]);
    const target = name =>
      join(dir, "public", "copilot-agentic-platform", name);
    await writeFile(target("roadmap.js"), await format(files.roadmap), "utf8");
    await writeFile(target("index.html"), files.index, "utf8");
    // A patch that does not even load is rejected outright.
    const invalid = await structuralProblem(target);
    if (invalid) return { ok: false, rejected: invalid };
    // Existing tests pin some snapshot values. A failure there is reported, not
    // hidden, so a person updates the pinned values while reviewing.
    const tests = runDataTests(dir);
    const patch = git(dir, ["diff", "--no-color"]);
    return {
      ok: Boolean(patch.trim()),
      patch,
      testsPassed: tests.passed,
      failingTests: tests.passed ? [] : failingTestNames(tests.output),
      output: tests.output,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function structuralProblem(target) {
  try {
    const module = await import(
      `${pathToFileURL(target("roadmap.js")).href}?gate=${Date.now()}`
    );
    if (!module.roadmap?.records) {
      return "roadmap.js no longer exports its records";
    }
    const html = await readFile(target("index.html"), "utf8");
    for (const id of ["catalog-data", "enrichment-data"]) {
      const match = html.match(
        new RegExp(`id="${id}">([\\s\\S]*?)<\\/script>`)
      );
      if (!match) return `index.html lost its ${id} block`;
      JSON.parse(match[1]);
    }
    return null;
  } catch (error) {
    return `The patched files do not load: ${String(error.message).slice(0, 200)}`;
  }
}

export function failingTestNames(output) {
  const names = new Set();
  for (const match of output.matchAll(/^\s*✖ (.+?) \(\d[\d.]*ms\)/gm)) {
    names.add(match[1]);
  }
  return [...names];
}
