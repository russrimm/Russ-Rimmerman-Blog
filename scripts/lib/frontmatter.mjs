// Shared reader for the frontmatter `draft:` value.
//
// The publishing and generator scripts read frontmatter with regular
// expressions instead of a YAML parser, so they have to agree with YAML on the
// cases that matter here: a trailing `# comment` is ignored, and booleans may
// be written `true`/`True`/`TRUE` or `false`/`False`/`FALSE`. The README
// frontmatter template itself puts a comment on this line.
//
// Returns true or false, or null when the value is not a YAML boolean. Callers
// treat null as "do not guess": the post is neither published nor announced.
export function parseDraftValue(raw) {
  const value = String(raw ?? "")
    .replace(/(^|\s)#.*$/, "")
    .trim();
  if (/^(?:true|True|TRUE)$/.test(value)) return true;
  if (/^(?:false|False|FALSE)$/.test(value)) return false;
  return null;
}
