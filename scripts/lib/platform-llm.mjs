// Judgment step for lifecycle labels that no deterministic source covers.
//
// The model is only ever shown excerpts copied from the official page, and its
// answer is accepted only when its quote can be found, word for word, in those
// excerpts and says something consistent with its verdict. A claim that cannot
// be traced to the page is discarded; it never becomes a finding.

import { mapPool } from "./platform-links.mjs";

export const LABEL_MEANING = {
  ga: "Generally available",
  available: "Available (in market)",
  rolling: "Rolling out to tenants",
  frontier: "Frontier early-access program",
  preview: "Public, private, or production-ready preview",
  retiring: "Retiring, with a replacement named",
};

export const LLM_SYSTEM = [
  "You check one lifecycle label on a public Microsoft product chart against excerpts copied from an official documentation page.",
  "Use ONLY the excerpts you are given. Do not use outside knowledge.",
  'Reply with one JSON object: {"verdict": "supports" | "contradicts" | "no-evidence", "quote": string, "note": string}.',
  '"supports": an excerpt states the lifecycle that matches the label, for this exact product.',
  '"contradicts": an excerpt states a different lifecycle for this exact product (for example the label says generally available but an excerpt says the product is in preview).',
  '"no-evidence": the excerpts do not state the lifecycle of this exact product, or they only describe a sub-feature, a related product, or a different platform.',
  '"quote" must be copied character for character from one excerpt (at most 300 characters). Leave it empty for "no-evidence".',
  '"note" is one short, neutral sentence. When unsure, answer "no-evidence". Describe facts only; never criticize a product.',
].join("\n");

export function buildLlmRequest({ name, claim, url, pageTitle, excerpts }) {
  return {
    system: LLM_SYSTEM,
    user: JSON.stringify({
      product: name,
      label: claim,
      labelMeaning: LABEL_MEANING[claim] ?? claim,
      sourceUrl: url,
      sourceTitle: pageTitle,
      excerpts,
    }),
  };
}

export const normalizeQuote = value =>
  String(value)
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const GA = /\bgenerally available\b|\bgeneral availability\b|\bGA\b/i;
const PREVIEW = /\bpreview\b/i;
const EARLIER =
  /\bpreview\b|\bin development\b|\bcoming soon\b|\bretir|\b(?:not|isn['\u2019]t)\s+(?:yet\s+)?(?:generally\s+)?available\b/i;
const AVAILABLE =
  /\bavailable\b|\brolling out\b|\brollout\b|\bgenerally available\b/i;
const RETIRING =
  /\bretir|\bdeprecat|\bend of support\b|\bsunset|\bno longer\b/i;

// What a quote must contain to back each verdict for each label. These
// patterns reject a quote that is real but unrelated to the claim.
const SUPPORTS = {
  ga: GA,
  available: AVAILABLE,
  rolling: /\brolling out\b|\brollout\b|\bavailable\b/i,
  frontier: /\bfrontier\b/i,
  preview: PREVIEW,
  retiring: RETIRING,
};
const CONTRADICTS = {
  ga: EARLIER,
  available: EARLIER,
  rolling: EARLIER,
  frontier: GA,
  preview: GA,
};

export function validateLlmVerdict(raw, { claim, excerpts }) {
  const none = (rejected = null) => ({
    verdict: "no-evidence",
    quote: "",
    note: raw?.note ? String(raw.note).slice(0, 240) : "",
    ...(rejected ? { rejected } : {}),
  });
  if (!raw || typeof raw !== "object") return none("unparseable reply");
  const verdict = raw.verdict;
  if (!["supports", "contradicts", "no-evidence"].includes(verdict)) {
    return none("unknown verdict");
  }
  if (verdict === "no-evidence") return none();
  const quote = typeof raw.quote === "string" ? raw.quote.trim() : "";
  if (quote.length < 12 || quote.length > 400) {
    return none("quote missing or out of range");
  }
  const haystack = excerpts.map(normalizeQuote);
  const needle = normalizeQuote(quote);
  if (!haystack.some(text => text.includes(needle))) {
    return none("quote not found verbatim in the page excerpts");
  }
  const required = (verdict === "supports" ? SUPPORTS : CONTRADICTS)[claim];
  if (!required) return none("verdict not applicable to this label");
  if (!required.test(quote)) {
    return none("quote does not state a lifecycle consistent with the verdict");
  }
  // "Not generally available yet" contains the words of the label it denies.
  if (
    verdict === "supports" &&
    claim !== "retiring" &&
    (NEGATION.test(quote) || FUTURE.test(quote))
  ) {
    return none("quote is negated or describes a future state");
  }
  return {
    verdict,
    quote,
    note: raw.note ? String(raw.note).slice(0, 240) : "",
  };
}

// Deterministic first pass: a whole sentence on the product's OWN documentation
// page that names the product and states its lifecycle in the present tense. It
// only applies to dedicated pages whose title names the product. It declines
// negated or future wording, partial sentences, and any sentence that mixes
// generally available and preview wording.
const FUTURE =
  /\b(?:will|going to|planned|expected|upcoming|soon|target(?:ed)?)\b/i;
const NEGATION =
  /\b(?:not|no longer|never|yet|until|without|cannot)\b|n['\u2019]t\b/i;
const STATES = { ga: GA, preview: PREVIEW };
const WHOLE_SENTENCE = /^[A-Z0-9][\s\S]*[.!?]$/;
const STATES_FACT = /\b(?:is|are|was|were|has|have|became|reached|now)\b/i;

const isStatement = sentence =>
  sentence.length <= 300 &&
  !sentence.includes("\u2026") &&
  WHOLE_SENTENCE.test(sentence) &&
  STATES_FACT.test(sentence);

export function corroborateByText({ name, claim, excerpts, pageTitle, match }) {
  const wanted = STATES[claim];
  if (match !== "dedicated" || !wanted) return null;
  const short = normalizeQuote(name.replace(/\s*\([^)]*\)/g, ""));
  if (short.length < 4) return null;
  if (!normalizeQuote(pageTitle ?? "").includes(short)) return null;
  const opposite = claim === "ga" ? PREVIEW : GA;
  const quote = excerpts.find(
    sentence =>
      isStatement(sentence) &&
      normalizeQuote(sentence).includes(short) &&
      wanted.test(sentence) &&
      !opposite.test(sentence) &&
      !FUTURE.test(sentence) &&
      !NEGATION.test(sentence)
  );
  return quote
    ? {
        verdict: "supports",
        quote,
        note: "Sentence names the product and states this lifecycle.",
        method: "text-match",
      }
    : null;
}

// `chat({system, user})` resolves to a parsed JSON object or null.
export async function runLlmChecks({
  items,
  chat,
  concurrency = 3,
  limit = Infinity,
}) {
  const stats = {
    eligible: items.length,
    requested: 0,
    answered: 0,
    failures: 0,
    supports: 0,
    contradicts: 0,
    noEvidence: 0,
    rejected: 0,
    skippedByLimit: Math.max(0, items.length - limit),
  };
  const verdicts = new Map();
  const ask = async item => {
    try {
      return await chat(buildLlmRequest(item));
    } catch {
      return null;
    }
  };
  await mapPool(items.slice(0, limit), concurrency, async item => {
    stats.requested++;
    let reply = await ask(item);
    if (reply === null) reply = await ask(item);
    if (reply === null) {
      stats.failures++;
      return;
    }
    stats.answered++;
    const verdict = validateLlmVerdict(reply, item);
    if (verdict.rejected) stats.rejected++;
    if (verdict.verdict === "supports") stats.supports++;
    else if (verdict.verdict === "contradicts") stats.contradicts++;
    else stats.noEvidence++;
    verdicts.set(item.id, { ...verdict, url: item.url });
  });
  return { verdicts, stats };
}
