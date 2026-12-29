import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectAgentSite } from "../tools/oaw-inspector.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("inspectAgentSite parses CivicBid Exchange manifest, 2-agent topology, and public bridge", async () => {
  const baseUrl = "https://davendrabearsoft.github.io/civicbid-open-agentic-web/";

  const mockFetch = async (url) => {
    const rel = url.replace(baseUrl, "");
    const filePath = path.join(rootDir, rel);
    const raw = await fs.readFile(filePath, "utf8");
    return {
      ok: true,
      status: 200,
      headers: new Map([["access-control-allow-origin", "*"]]),
      json: async () => JSON.parse(raw),
    };
  };

  const report = await inspectAgentSite(baseUrl, { fetchImpl: mockFetch });
  assert.equal(report.brand, "CivicBid Exchange");
  assert.equal(report.directByok, true);
  assert.equal(report.selfContainedRuntime, true);
  assert.equal(report.linksOk, true);
  assert.equal(report.networks.length, 1);
  assert.equal(report.networks[0].agentCount, 2);
  assert.deepEqual(
    report.networks[0].agents.map((a) => a.name),
    ["civicbid_assistant", "compliance_reviewer"]
  );
  assert.equal(report.bridge.ok, true);
  assert.equal(report.bridge.manifest.actions.module, "./bridge-actions.js");
});
