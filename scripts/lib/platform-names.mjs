// Product-name and capitalization checks for the Copilot platform chart.
//
// Only names that are certain are listed here. A name that is merely
// debatable is left out: this check reports, it does not guess.

import { collapse, decodeEntities } from "./platform-links.mjs";

// Exact official spelling. Any other capitalization of the same words is
// reported. Longer names come first so a longer match claims its text before
// a shorter name inside it does.
export const CANONICAL_NAMES = [
  "Microsoft 365 Copilot Chat",
  "Microsoft 365 Copilot",
  "Microsoft Copilot Studio",
  "Copilot Studio",
  "Microsoft Foundry",
  "GitHub Copilot",
  "GitHub",
  "Power Platform",
  "Power Apps",
  "Power Automate",
  "Power BI",
  "Microsoft Entra ID",
  "Microsoft Purview",
  "Microsoft Defender",
  "Microsoft Intune",
  "Microsoft Fabric",
  "Security Copilot",
  "Dynamics 365",
  "OneLake",
  "SharePoint",
  "OneDrive",
  "PowerPoint",
  "Dataverse",
];

// Names that were retired or are not the official form. `replacement` is the
// current official name. A sentence that explains the history ("formerly ...")
// may keep the old name.
export const OUTDATED_NAMES = [
  { pattern: /\bAzure AI Foundry\b/g, replacement: "Microsoft Foundry" },
  {
    pattern: /\bAzure (?:AD|Active Directory)\b/g,
    replacement: "Microsoft Entra ID",
  },
  { pattern: /\bPower Virtual Agents\b/g, replacement: "Copilot Studio" },
  { pattern: /\bBing Chat\b/g, replacement: "Microsoft Copilot" },
  { pattern: /\bAzure Sentinel\b/g, replacement: "Microsoft Sentinel" },
  { pattern: /\bAzure Purview\b/g, replacement: "Microsoft Purview" },
  {
    pattern: /\b(?:Office 365 Copilot|Microsoft Copilot 365|Copilot 365)\b/g,
    replacement: "Microsoft 365 Copilot",
  },
  { pattern: /\bM365 Copilot\b/g, replacement: "Microsoft 365 Copilot" },
  { pattern: /\bCopilot Studios\b/g, replacement: "Copilot Studio" },
  { pattern: /\bCo-pilot\b/gi, replacement: "Copilot" },
];

const HISTORICAL =
  /\b(?:formerly|previously|renamed|rebrand(?:ed)?|was called|known as|used to be|originally|replaced)\b/i;

const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sentenceAround = (text, index, length) => {
  const start = Math.max(
    text.lastIndexOf(". ", index) + 1,
    text.lastIndexOf("! ", index) + 1,
    text.lastIndexOf("? ", index) + 1,
    0
  );
  const ends = [". ", "! ", "? "]
    .map(mark => text.indexOf(mark, index + length))
    .filter(end => end !== -1);
  const end = ends.length ? Math.min(...ends) + 1 : text.length;
  return text.slice(start, end).trim();
};

const stripUrls = text =>
  text.replace(/https?:\/\/[^\s"'<>)\]]+/g, m => " ".repeat(m.length));

const excerpt = (text, index, length) =>
  collapse(text.slice(Math.max(0, index - 50), index + length + 50));

export function checkNames(entries) {
  const findings = [];
  for (const { path, text } of entries) {
    if (typeof text !== "string" || !text.trim()) continue;
    // Blank out URLs rather than deleting them so match offsets stay valid.
    const prose = stripUrls(text);
    const claimed = [];
    const overlaps = (start, end) =>
      claimed.some(([from, to]) => start < to && end > from);
    for (const name of CANONICAL_NAMES) {
      const pattern = new RegExp(
        // Not part of a longer word, a path, or a domain such as github.com.
        `(?<![A-Za-z0-9_\\-/.@])${escapeRe(name)}(?![A-Za-z0-9_\\-/@]|\\.[A-Za-z])`,
        "gi"
      );
      for (const match of prose.matchAll(pattern)) {
        const end = match.index + match[0].length;
        if (overlaps(match.index, end)) continue;
        claimed.push([match.index, end]);
        if (match[0] !== name) {
          findings.push({
            kind: "capitalization",
            path,
            found: match[0],
            expected: name,
            context: excerpt(prose, match.index, match[0].length),
          });
        }
      }
    }
    for (const { pattern, replacement } of OUTDATED_NAMES) {
      for (const match of prose.matchAll(pattern)) {
        const sentence = sentenceAround(prose, match.index, match[0].length);
        if (HISTORICAL.test(sentence)) continue;
        findings.push({
          kind: "outdated-name",
          path,
          found: match[0],
          expected: replacement,
          context: excerpt(prose, match.index, match[0].length),
        });
      }
    }
  }
  return findings;
}

// Paths whose text is a verbatim source title or label rather than prose that
// the page asserts in its own voice. These keep the source's spelling.
const SOURCE_TEXT_PATH = /(?:\.title|\.label|\.learn\.title)$/;
const IDENTIFIER_KEYS = new Set([
  "id",
  "icons",
  "url",
  "match",
  "color",
  "type",
]);

export function collectDisplayStrings({
  catalog,
  enrichment,
  reviews,
  roadmapItems,
  html,
}) {
  const entries = [];
  const walk = (value, path) => {
    if (typeof value === "string") {
      if (!SOURCE_TEXT_PATH.test(path)) entries.push({ path, text: value });
    } else if (Array.isArray(value)) {
      value.forEach((child, index) => walk(child, `${path}.${index}`));
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (!IDENTIFIER_KEYS.has(key)) walk(child, `${path}.${key}`);
      }
    }
  };
  walk(catalog, "catalog");
  walk(enrichment, "enrichment");
  walk(reviews, "reviews");
  walk(roadmapItems, "roadmap.items");
  const visible = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  entries.push({ path: "page", text: collapse(decodeEntities(visible)) });
  return entries;
}
