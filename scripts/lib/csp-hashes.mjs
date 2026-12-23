// Build-time Content Security Policy hashes for inline scripts and styles.
//
// The site is static, so a per-request nonce is not possible. Instead the
// build hashes every inline <script> and <style> it emits and lists those
// hashes in the CSP header, which lets script-src and style-src drop
// 'unsafe-inline'. A browser that understands hashes ignores 'unsafe-inline'
// anyway, so the hashes are what actually gate inline code.
import { createHash } from "node:crypto";

// JSON-LD, import maps, and speculation rules are data blocks. The browser
// never executes them, so script-src does not apply to them.
const DATA_BLOCK = /json|importmap|speculationrules/i;

// The HTML parser normalizes line endings before the browser hashes an inline
// block. A page checked out with CRLF line endings would otherwise produce a
// hash the browser never computes.
export function hashSource(text) {
  const normalized = String(text).replace(/\r\n?/g, "\n");
  const digest = createHash("sha256")
    .update(normalized, "utf8")
    .digest("base64");
  return `'sha256-${digest}'`;
}

// Returns the text of every inline script the browser would execute and every
// inline style block. Scripts with a src attribute are external, so script-src
// matches them by origin instead.
export function collectInlineBlocks(html) {
  const scripts = [];
  const styles = [];
  for (const [, attributes, body] of html.matchAll(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi
  )) {
    if (/\ssrc\s*=/i.test(attributes) || body === "") continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1] ?? "";
    if (DATA_BLOCK.test(type)) continue;
    scripts.push(body);
  }
  for (const [, body] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    if (body !== "") styles.push(body);
  }
  return { scripts, styles };
}

// Replaces 'unsafe-inline' and any earlier sha256 hashes in script-src and
// style-src with the hashes of the given blocks. Other directives, including
// script-src-attr and style-src-attr, are left alone, and running it twice
// gives the same policy.
export function applyHashes(policy, { scripts = [], styles = [] }) {
  const blocks = { "script-src": scripts, "style-src": styles };
  return policy
    .split(";")
    .map(part => {
      const [name, ...values] = part.trim().split(/\s+/);
      if (!Object.hasOwn(blocks, name)) return part.trim();
      const kept = values.filter(
        value => value !== "'unsafe-inline'" && !value.startsWith("'sha256-")
      );
      const hashes = [...new Set(blocks[name].map(hashSource))].sort();
      return [name, ...kept, ...hashes].join(" ");
    })
    .filter(Boolean)
    .join("; ");
}
