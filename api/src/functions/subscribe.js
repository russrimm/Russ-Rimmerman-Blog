const { app } = require("@azure/functions");

// Basic RFC-5322-ish email sanity check. The provider does the authoritative
// validation; this just avoids obviously bad input reaching the API.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROVIDER_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 1_024;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1_000;
const RATE_LIMIT_MAX_CLIENTS = 1_000;
// This is a worker-local abuse brake. Distributed enforcement belongs at the
// Azure edge because Functions instances do not share process memory.
const instanceRateLimits = new Map();

function headerIps(value) {
  return (value ?? "")
    .split(",")
    .map(entry => entry.trim())
    .filter(Boolean);
}

function isPublicIp(value) {
  if (!value || value.length > 128) return false;
  if (value.includes(":")) {
    const lower = value.toLowerCase();
    if (
      lower === "::1" ||
      lower.startsWith("fe80:") ||
      lower.startsWith("fc") ||
      lower.startsWith("fd")
    ) {
      return false;
    }
    return /^[0-9a-f:]+$/i.test(value);
  }
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return false;
  const parts = value.split(".").map(Number);
  if (parts.some(part => part > 255)) return false;
  if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return false;
  if (parts[0] === 192 && parts[1] === 168) return false;
  if (parts[0] === 169 && parts[1] === 254) return false;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
  return true;
}

/**
 * Prefer a platform-set client address. Azure Front Door overwrites
 * `x-azure-clientip`, so a caller cannot spoof it when that header is present.
 * Otherwise walk `x-forwarded-for` from the right and skip private hops, so a
 * spoofed left-hand value does not win and a private proxy hop does not
 * collapse every visitor into one bucket.
 */
function clientAddress(request) {
  const platform =
    headerIps(request.headers.get("x-azure-clientip"))[0] ||
    headerIps(request.headers.get("x-client-ip"))[0];
  if (platform && isPublicIp(platform)) return platform.slice(0, 128);

  const forwarded = headerIps(request.headers.get("x-forwarded-for"));
  for (let index = forwarded.length - 1; index >= 0; index -= 1) {
    if (isPublicIp(forwarded[index])) return forwarded[index].slice(0, 128);
  }
  return forwarded.at(-1)?.slice(0, 128) || "unknown";
}

function hostOf(value) {
  if (!value) return "";
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return "";
  }
}

function splitHeaderList(value) {
  return (value ?? "")
    .split(",")
    .map(entry => entry.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Hosts this function is willing to accept browser form posts from.
 *
 * Static Web Apps proxies `/api/*` to a managed Functions host, so `request.url`
 * carries that internal hostname rather than the one the browser typed. Deriving
 * the expected origin from `request.url` therefore rejects every real browser
 * request, because browsers send `Origin` on POST even when it is same-origin.
 *
 * Testing against a deployed environment showed Static Web Apps does not pass
 * the public hostname through in `x-forwarded-host` or `host` either, so
 * ALLOWED_ORIGINS is the source of truth in production and must list every
 * hostname the site is served from. The forwarded headers are kept as a
 * fallback so local `swa start` development works without extra configuration.
 *
 * Neither source is attacker-controlled from a browser: a cross-site page cannot
 * add its own forwarded headers without tripping a CORS preflight that this
 * function never answers.
 */
function allowedHosts(request) {
  const configured = splitHeaderList(process.env.ALLOWED_ORIGINS).map(
    entry => hostOf(entry) || entry
  );

  const forwarded = [
    ...splitHeaderList(request.headers.get("x-forwarded-host")),
    ...splitHeaderList(request.headers.get("host")),
  ];

  return new Set([...configured, ...forwarded].filter(Boolean));
}

function isAllowedOrigin(request) {
  const origin = request.headers.get("origin");
  // Non-browser clients omit Origin, and there is no cross-site risk to defend
  // against when no browser is involved.
  if (!origin) return true;

  const originHost = hostOf(origin);
  if (!originHost) return false;

  return allowedHosts(request).has(originHost);
}

function consumeRateLimit(request, now = Date.now()) {
  const key = clientAddress(request);
  const existing = instanceRateLimits.get(key);
  const current =
    !existing || now - existing.startedAt >= RATE_LIMIT_WINDOW_MS
      ? { startedAt: now, count: 0 }
      : existing;

  current.count += 1;
  instanceRateLimits.delete(key);
  instanceRateLimits.set(key, current);

  for (const [client, limit] of instanceRateLimits) {
    if (now - limit.startedAt >= RATE_LIMIT_WINDOW_MS) {
      instanceRateLimits.delete(client);
    }
  }
  while (instanceRateLimits.size > RATE_LIMIT_MAX_CLIENTS) {
    instanceRateLimits.delete(instanceRateLimits.keys().next().value);
  }

  return {
    allowed: current.count <= RATE_LIMIT_MAX,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((current.startedAt + RATE_LIMIT_WINDOW_MS - now) / 1_000)
    ),
  };
}

async function readBoundedBody(request) {
  if (request.body && typeof request.body.getReader === "function") {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let byteLength = 0;
    let text = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > MAX_BODY_BYTES) {
        await reader.cancel();
        return { tooLarge: true, text: "" };
      }
      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();
    return { tooLarge: false, text };
  }

  const text = await request.text();
  return {
    tooLarge: Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES,
    text,
  };
}

const KIT_API_BASE = "https://api.kit.com/v4";

function readEnv(name) {
  return (process.env[name] ?? "").trim();
}

/**
 * Subscribe an email address via Kit API v4.
 *
 * The Kit API key is read from Azure app settings (environment variables) so
 * it is never exposed to the browser:
 *
 *   KIT_API_KEY   required. V4 key from Kit Settings → Developer.
 *   KIT_FORM_ID   optional. Numeric form ID (preferred; enables double opt-in).
 *   KIT_TAG_ID    optional. Numeric tag ID (organizes the list; does not trigger DOI).
 *
 * Creating a subscriber as `active` (the API default) confirms them
 * immediately and skips double opt-in, even if you then add them to a form.
 * Create as `inactive` when a form is configured so Kit can send its
 * confirmation email.
 * See: https://help.kit.com/en/articles/2971364-the-all-important-double-opt-in
 *
 * If KIT_API_KEY is not set the endpoint returns 501 and the form shows a
 * friendly "not available yet" message — it never silently discards a signup.
 */
async function kitPost(path, apiKey, body) {
  const res = await fetch(`${KIT_API_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Kit-Api-Key": apiKey,
    },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    body: JSON.stringify(body),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* some responses may have an empty body */
  }

  if (res.ok) {
    return { ok: true, status: res.status, data };
  }

  const kitErrors = Array.isArray(data?.errors)
    ? data.errors.filter(item => typeof item === "string")
    : [];
  const first = kitErrors[0] ?? "";

  if (res.status === 422 && /email/i.test(first)) {
    return {
      ok: false,
      status: 400,
      message: "Please enter a valid email address.",
    };
  }

  if (res.status === 429) {
    return {
      ok: false,
      status: 429,
      message: "Too many requests. Please try again in a moment.",
    };
  }

  return {
    ok: false,
    status: 502,
    message: "Subscription failed. Please try again later.",
    upstreamStatus: res.status,
    upstreamCode: first || undefined,
  };
}

async function subscribeKit(email, referrer, context) {
  const apiKey = readEnv("KIT_API_KEY");
  const formId = readEnv("KIT_FORM_ID");
  const tagId = readEnv("KIT_TAG_ID");

  if (formId && !/^\d+$/.test(formId)) {
    context.error("KIT_FORM_ID must be a numeric Kit form ID");
    return {
      ok: false,
      status: 500,
      message: "Subscription failed. Please try again later.",
    };
  }
  if (tagId && !/^\d+$/.test(tagId)) {
    context.error("KIT_TAG_ID must be a numeric Kit tag ID");
    return {
      ok: false,
      status: 500,
      message: "Subscription failed. Please try again later.",
    };
  }

  const createBody = { email_address: email };
  if (formId) createBody.state = "inactive";

  const created = await kitPost("/subscribers", apiKey, createBody);
  if (!created.ok) return created;

  if (formId) {
    const added = await kitPost(`/forms/${formId}/subscribers`, apiKey, {
      email_address: email,
      referrer,
    });
    if (!added.ok) return added;
  }

  if (tagId) {
    const tagged = await kitPost(`/tags/${tagId}/subscribers`, apiKey, {
      email_address: email,
    });
    if (!tagged.ok) return tagged;
  }

  return {
    ok: true,
    status: 200,
    message: formId
      ? "Check your inbox to confirm your subscription."
      : "You're subscribed. Thanks for joining!",
  };
}

async function handler(request, context) {
  const json = (status, payload, additionalHeaders = {}) => ({
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
      ...additionalHeaders,
    },
    jsonBody: payload,
  });

  const available = Boolean(readEnv("KIT_API_KEY"));

  if (request.method === "GET") {
    return json(200, {
      available,
      message: available
        ? "Newsletter sign-up is available."
        : "Newsletter sign-up isn't available yet — check back soon.",
    });
  }

  // Brake every POST before reading the body, including malformed JSON.
  // The browser form always sends Origin; a missing Origin is not a
  // same-origin form post.
  const rateLimit = consumeRateLimit(request);
  if (!rateLimit.allowed) {
    return json(
      429,
      {
        ok: false,
        message: "Too many subscription attempts. Please try again later.",
      },
      { "Retry-After": String(rateLimit.retryAfterSeconds) }
    );
  }

  if (!request.headers.get("origin") || !isAllowedOrigin(request)) {
    return json(403, { ok: false, message: "Request origin is not allowed." });
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return json(415, { ok: false, message: "Request must be JSON." });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return json(413, { ok: false, message: "Request is too large." });
  }

  const body = await readBoundedBody(request);
  if (body.tooLarge) {
    return json(413, { ok: false, message: "Request is too large." });
  }

  let data;
  try {
    data = JSON.parse(body.text);
  } catch {
    return json(400, { ok: false, message: "Invalid request." });
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return json(400, { ok: false, message: "Invalid request." });
  }

  // Honeypot: real users leave this empty. Bots fill it in.
  if (data && typeof data.website === "string" && data.website.trim() !== "") {
    // Pretend success so bots don't learn they were caught.
    return json(200, {
      ok: true,
      message: "You're subscribed. Thanks for joining!",
    });
  }

  const email =
    typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return json(400, {
      ok: false,
      message: "Please enter a valid email address.",
    });
  }

  if (!available) {
    return json(501, {
      ok: false,
      message: "Newsletter sign-up isn't available yet — check back soon.",
    });
  }

  const referrer =
    request.headers.get("referer") ||
    request.headers.get("origin") ||
    "https://www.russrimmerman.com/";

  let result;
  try {
    result = await subscribeKit(email, referrer, context);
  } catch (err) {
    context.error("Newsletter subscription error", err);
    return json(502, {
      ok: false,
      message: "Subscription failed. Please try again later.",
    });
  }

  if (!result.ok && result.upstreamStatus) {
    context.warn(
      `Newsletter provider rejected signup with status ${result.upstreamStatus}${
        result.upstreamCode ? ` (${result.upstreamCode})` : ""
      }.`
    );
  }

  return json(result.status, { ok: result.ok, message: result.message });
}

app.http("subscribe", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  route: "subscribe",
  handler,
});

module.exports = {
  handler,
  resetRateLimitsForTests: () => instanceRateLimits.clear(),
};
