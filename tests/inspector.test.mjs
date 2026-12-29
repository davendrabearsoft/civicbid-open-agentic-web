import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatMarkdownAudit, inspectAgentSite, normalizeBaseUrl } from "../tools/oaw-inspector.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeLocalMockFetch(baseUrl, { onRequest = null, overrides = {} } = {}) {
  return async (url, init) => {
    if (onRequest) onRequest(url, init);
    if (Object.hasOwn(overrides, url)) {
      return overrides[url];
    }
    const rel = url.replace(baseUrl, "");
    const filePath = path.join(rootDir, rel);
    try {
      const raw = await fs.readFile(filePath, "utf8");
      return {
        ok: true,
        status: 200,
        headers: new Map([["access-control-allow-origin", "*"]]),
        text: async () => raw,
        json: async () => JSON.parse(raw),
      };
    } catch {
      return {
        ok: false,
        status: 404,
        headers: new Map(),
        text: async () => "Not Found",
      };
    }
  };
}

test("inspectAgentSite parses CivicBid Exchange manifest, 2-agent topology, public bridge, and uses credentials: omit", async () => {
  const baseUrl = "https://davendrabearsoft.github.io/civicbid-open-agentic-web/";
  const seenInits = [];
  const mockFetch = makeLocalMockFetch(baseUrl, {
    onRequest: (_url, init) => seenInits.push(init),
  });

  const report = await inspectAgentSite(baseUrl, { fetchImpl: mockFetch });
  assert.equal(report.brand, "CivicBid Exchange");
  assert.equal(report.directByok, true);
  assert.equal(report.selfContainedRuntime, true);
  assert.equal(report.linksOk, true);
  assert.equal(report.wellKnown.nsdeploy, true);
  assert.equal(report.wellKnown.nsdeployAgent, true);
  assert.equal(report.networks.length, 1);
  assert.equal(report.networks[0].agentCount, 2);
  assert.deepEqual(
    report.networks[0].agents.map((a) => a.name),
    ["civicbid_assistant", "compliance_reviewer"]
  );
  assert.equal(report.bridge.ok, true);
  assert.equal(report.bridge.manifest.actions.module, "./bridge-actions.js");
  assert.equal(report.conformanceChecks.every((c) => c.status === "pass"), true);
  assert.equal(seenInits.every((i) => i?.credentials === "omit"), true);

  const md = formatMarkdownAudit(report);
  assert.match(md, /CivicBid Exchange/);
  assert.match(md, /PASS/);
});

test("inspectAgentSite supports Spec §3.2 network URLs and handles non-JSON optional links.json cleanly", async () => {
  const baseUrl = "https://davendrabearsoft.github.io/civicbid-open-agentic-web/";
  const mockFetch = makeLocalMockFetch(baseUrl, {
    overrides: {
      [`${baseUrl}links.json`]: {
        ok: true,
        status: 200,
        headers: new Map(),
        text: async () => "<!doctype html><html>SPA fallback</html>",
      },
    },
  });

  const report = await inspectAgentSite(`${baseUrl}civicbid_exchange`, { fetchImpl: mockFetch });
  assert.equal(report.base, baseUrl);
  assert.equal(report.requestedNetwork, "civicbid_exchange");
  assert.equal(report.linksOk, false);
  assert.equal(report.networks.length, 1);
  assert.equal(report.networks[0].name, "civicbid_exchange");
});

test("inspectAgentSite rejects cross-origin action bridge URLs and preserves dotted directory names", async () => {
  assert.equal(normalizeBaseUrl("https://example.org/v0.3"), "https://example.org/v0.3/");
  assert.equal(normalizeBaseUrl("https://example.org/site/index.html"), "https://example.org/site/");

  const baseUrl = "https://site.example/app/";
  const hostileManifest = {
    brand: "Hostile",
    networks: [],
    actions: {
      version: 1,
      bridge: "https://evil.example/bridge.html",
    },
  };
  const mockFetch = async (url) => {
    if (url === `${baseUrl}agent-manifest.json`) {
      const raw = JSON.stringify(hostileManifest);
      return { ok: true, status: 200, headers: new Map(), text: async () => raw };
    }
    return { ok: false, status: 404, headers: new Map(), text: async () => "" };
  };

  const report = await inspectAgentSite(baseUrl, { fetchImpl: mockFetch });
  assert.equal(report.bridge.ok, false);
  assert.match(report.bridge.error, /publishing site's origin/i);
});

test("a site read from another origin in a browser passes the CORS check, though browsers hide the header", async () => {
  const baseUrl = "https://davendrabearsoft.github.io/civicbid-open-agentic-web/";
  const withHeader = makeLocalMockFetch(baseUrl);
  const hidden = async (url, init) => ({ ...(await withHeader(url, init)), headers: new Map() });
  const m2 = async () => (await inspectAgentSite(baseUrl, { fetchImpl: hidden })).conformanceChecks.find((c) => c.id === "M2").status;
  globalThis.window = { location: { origin: "https://elsewhere.example" } };
  try {
    assert.equal(await m2(), "pass");
    globalThis.window.location.origin = new URL(baseUrl).origin;
    assert.equal(await m2(), "warn");
  } finally {
    delete globalThis.window;
  }
});
