import assert from "node:assert/strict";
import test from "node:test";
import {
  applyHashes,
  collectInlineBlocks,
  hashSource,
} from "./lib/csp-hashes.mjs";

const policy =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://giscus.app; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; style-src-attr 'none'; upgrade-insecure-requests";

test("hashSource matches the SHA-256 a browser computes", () => {
  assert.equal(
    hashSource("alert(1)"),
    "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='"
  );
});

test("hashSource normalizes CRLF so a Windows checkout hashes the same", () => {
  assert.equal(hashSource("a\r\nb"), hashSource("a\nb"));
  assert.equal(
    hashSource("a\nb"),
    "'sha256-fhj3NzEbLcOy8mndeDlrA1HxT7Zu+oefdoyyMYGIPHg='"
  );
});

test("collectInlineBlocks keeps executable inline scripts and styles only", () => {
  const html = [
    '<script src="/a.js"></script>',
    '<script async src="https://giscus.app/client.js"></script>',
    '<script type="application/ld+json">{"@context":"x"}</script>',
    '<script type="importmap">{"imports":{}}</script>',
    "<script></script>",
    "<script>const a = 1;</script>",
    '<SCRIPT type="module">import "./x.js";</SCRIPT>',
    "<style>.a{color:red}</style>",
    "<style></style>",
  ].join("\n");
  assert.deepEqual(collectInlineBlocks(html), {
    scripts: ["const a = 1;", 'import "./x.js";'],
    styles: [".a{color:red}"],
  });
});

test("applyHashes swaps 'unsafe-inline' for hashes in script-src and style-src only", () => {
  const result = applyHashes(policy, {
    scripts: ["alert(1)"],
    styles: ["a\nb"],
  });
  assert.equal(
    result,
    "default-src 'self'; script-src 'self' https://giscus.app 'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='; script-src-attr 'none'; style-src 'self' 'sha256-fhj3NzEbLcOy8mndeDlrA1HxT7Zu+oefdoyyMYGIPHg='; style-src-attr 'none'; upgrade-insecure-requests"
  );
});

test("applyHashes is idempotent, de-duplicates, and sorts hashes", () => {
  const blocks = { scripts: ["b", "a", "b"], styles: [] };
  const once = applyHashes(policy, blocks);
  assert.equal(applyHashes(once, blocks), once);
  const hashes = once.match(/script-src ([^;]*)/)[1].match(/'sha256-[^']+'/g);
  assert.equal(hashes.length, 2);
  assert.deepEqual(hashes, [...hashes].sort());
});

test("applyHashes replaces stale hashes instead of accumulating them", () => {
  const first = applyHashes(policy, { scripts: ["old"], styles: [] });
  const second = applyHashes(first, { scripts: ["new"], styles: [] });
  assert.ok(!second.includes(hashSource("old")));
  assert.ok(second.includes(hashSource("new")));
});

test("applyHashes drops 'unsafe-inline' even when a page has no inline styles", () => {
  const result = applyHashes(policy, { scripts: ["a"], styles: [] });
  assert.match(result, /style-src 'self'; style-src-attr/);
});
