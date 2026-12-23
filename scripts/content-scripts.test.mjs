import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseDraftValue } from "./lib/frontmatter.mjs";
import { parseFrontmatter } from "./lib/posts.mjs";

const setDraft = fileURLToPath(new URL("./set-draft.mjs", import.meta.url));

// set-draft.mjs reads and writes src/content/blog under the working directory,
// so every test runs the real CLI against its own throwaway tree.
function blogTree(t, posts) {
  const root = mkdtempSync(path.join(tmpdir(), "set-draft-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const blog = path.join(root, "src", "content", "blog");
  mkdirSync(blog, { recursive: true });
  for (const [slug, draftLine, pubDate = "2026-12-01"] of posts) {
    writeFileSync(
      path.join(blog, `${slug}.mdx`),
      `---\ntitle: "T"\ndescription: "D"\npubDate: ${pubDate}\n${draftLine}\ntags: ["Azure"]\n---\n\nBody\n`
    );
  }
  return {
    run(...args) {
      const result = spawnSync(process.execPath, [setDraft, ...args], {
        cwd: root,
        encoding: "utf8",
      });
      assert.equal(result.status, 0, result.stderr);
      return `${result.stdout}${result.stderr}`.trim();
    },
    read: slug => readFileSync(path.join(blog, `${slug}.mdx`), "utf8"),
  };
}

const frontmatter = (...lines) => `---\n${lines.join("\n")}\n---\n\nBody\n`;

test("parseDraftValue reads YAML booleans and ignores trailing comments", () => {
  for (const [raw, expected] of [
    ["true", true],
    [" True ", true],
    ["TRUE", true],
    ["true # hold until approved", true],
    ["false", false],
    ["False", false],
    ["false # set true to hide from the site", false],
    ["true#not-a-comment", null],
    ["# only a comment", null],
    ["yes", null],
    ['"true"', null],
    ["", null],
    [undefined, null],
  ]) {
    assert.equal(parseDraftValue(raw), expected, JSON.stringify(raw));
  }
});

test("set-draft reads a draft flag with a trailing comment the way YAML does", t => {
  const tree = blogTree(t, [
    ["commented-draft", "draft: true # hidden until approved"],
    ["commented-live", "draft: false # set true to hide from the site"],
    ["plain-draft", "draft: true"],
  ]);
  const listing = tree.run("--list");
  assert.match(listing, /^draft\s+2026-12-01 commented-draft$/m);
  assert.match(listing, /^live\s+2026-12-01 commented-live$/m);
  assert.match(listing, /^draft\s+2026-12-01 plain-draft$/m);
});

test("set-draft publishes a commented draft and drops the stale comment", t => {
  const tree = blogTree(t, [["held", "draft: true # hidden until approved"]]);
  assert.match(
    tree.run("--slug", "held", "--draft", "false"),
    /Set draft: false on held\./
  );
  assert.match(tree.read("held"), /^draft: false$/m);
  assert.doesNotMatch(tree.read("held"), /hidden until approved/);
  assert.match(
    tree.run("--slug", "held", "--draft", "false"),
    /No change: held is already live\./
  );
});

test("set-draft --publish-due publishes only drafts that are due", t => {
  const tree = blogTree(t, [
    ["due-commented", "draft: true # hold", "2026-12-01"],
    ["due-plain", "draft: true", "2026-12-02"],
    ["future", "draft: true # later", "2027-01-15"],
    ["already-live", "draft: false", "2026-11-01"],
  ]);
  const output = tree.run("--publish-due", "--today", "2026-12-10");
  assert.match(output, /Published due-commented/);
  assert.match(output, /Published due-plain/);
  assert.doesNotMatch(output, /future|already-live/);
  assert.match(tree.read("due-commented"), /^draft: false$/m);
  assert.match(tree.read("future"), /^draft: true # later$/m);
});

test("set-draft does not guess when the draft value is not a boolean", t => {
  const tree = blogTree(t, [["odd", "draft: maybe"]]);
  assert.match(tree.run("--list"), /^unknown\s+2026-12-01 odd$/m);
  const output = tree.run("--publish-due", "--today", "2026-12-31");
  assert.match(output, /Skipping odd: its draft value is not true or false\./);
  assert.doesNotMatch(output, /Published/);
  assert.match(tree.read("odd"), /^draft: maybe$/m);
});

test("parseFrontmatter reads tags in every position and drafts with comments", () => {
  assert.deepEqual(
    parseFrontmatter(frontmatter('title: "A"', 'tags: ["X", "Y"]')).tags,
    ["X", "Y"]
  );
  assert.deepEqual(
    parseFrontmatter(
      frontmatter('title: "A"', 'tags: ["X", "Y"]', "draft: false")
    ).tags,
    ["X", "Y"]
  );
  assert.deepEqual(
    parseFrontmatter(
      frontmatter('title: "A"', "tags:", '  - "X"', '  - "Y"', "draft: false")
    ).tags,
    ["X", "Y"]
  );

  const draftOf = (...lines) => parseFrontmatter(frontmatter(...lines)).draft;
  assert.equal(draftOf('title: "A"', "draft: true"), true);
  assert.equal(draftOf('title: "A"', "draft: true # hold"), true);
  assert.equal(draftOf('title: "A"', "draft: false # ready"), false);
  assert.equal(draftOf('title: "A"'), false);
  assert.equal(draftOf('title: "A"', "draft: maybe"), true);
});
