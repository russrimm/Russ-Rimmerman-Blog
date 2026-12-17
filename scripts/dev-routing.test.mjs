import assert from "node:assert/strict";
import test from "node:test";
import config from "../astro.config.mjs";

const plugin = config.vite.plugins.find(
  candidate => candidate.name === "standalone-chart-dev-route"
);

function rewrite(url, method = "GET") {
  let middleware;
  plugin.configureServer({
    middlewares: {
      use(handler) {
        middleware = handler;
      },
    },
  });
  const request = { url, method };
  let continued = false;
  middleware(request, {}, () => {
    continued = true;
  });
  assert.equal(continued, true);
  return request.url;
}

test("chart directory URLs serve the public index and preserve query parameters", () => {
  for (const path of [
    "/copilot-agentic-platform",
    "/copilot-agentic-platform/",
  ]) {
    for (const method of ["GET", "HEAD"]) {
      assert.equal(
        rewrite(path, method),
        "/copilot-agentic-platform/index.html"
      );
      assert.equal(
        rewrite(`${path}?scoutTheme=dark`, method),
        "/copilot-agentic-platform/index.html?scoutTheme=dark"
      );
    }
  }
});

test("other routes, chart assets, and non-read requests are left unchanged", () => {
  for (const path of [
    "/",
    "/blog/",
    "/copilot-agentic-platform/index.html",
    "/copilot-agentic-platform/roadmap.js",
    "/copilot-agentic-platform/releases.js",
    "/copilot-agentic-platform/missing",
    "/copilot-agentic-platform-other",
    undefined,
  ]) {
    assert.equal(rewrite(path), path);
  }
  for (const method of ["POST", "PUT", "DELETE"]) {
    assert.equal(
      rewrite("/copilot-agentic-platform/", method),
      "/copilot-agentic-platform/"
    );
  }
});
