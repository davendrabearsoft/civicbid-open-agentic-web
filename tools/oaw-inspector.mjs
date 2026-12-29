/**
 * Open Agentic Web (MVP 0.3) Site Discovery, Pre-Flight Audit & Action Bridge Client
 * MIT License - BearSoft LLC (Reusable community utility built for the Open Agentic Web Challenge)
 *
 * Zero-dependency ES module usable in both modern browsers and Node.js 22+.
 * - Discovers agent-manifest.json, links.json, .well-known/*, agent-mcp.json, network topology, and action bridge.
 * - Supports Spec §3.2 site, page, and network URLs (with parent-folder manifest fallback).
 * - Enforces Spec §3.4 credentials: "omit" and strict same-origin/protocol checks on bridge URLs.
 * - Runs a Stage 1 pre-flight conformance checklist and executes read-only bridge actions over nsdeploy-actions-v1.
 */

const ACTION_PROTOCOL = "nsdeploy-actions-v1";
const MAX_NETWORKS = 20;
const FETCH_TIMEOUT_MS = 15000;
const KNOWN_FILE_EXT = /\.(html?|json|hocon|conf|js|mjs|txt|md|xml)$/i;
const SECRET_PATTERN = /\b(sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,}|Bearer\s+[A-Za-z0-9._-]{20,})\b/;

export function assertHttpUrl(rawUrl, baseUrl = undefined) {
  const parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("URL must use http:// or https://");
  }
  if (parsed.origin === "null" || parsed.username || parsed.password) {
    throw new Error("URL must have a standard origin with no embedded credentials.");
  }
  return parsed;
}

export function normalizeBaseUrl(rawUrl) {
  const parsed = assertHttpUrl(rawUrl);
  const cleanPath = parsed.pathname.endsWith("/")
    ? parsed.pathname
    : KNOWN_FILE_EXT.test(parsed.pathname)
      ? parsed.pathname.replace(/[^/]+$/, "")
      : `${parsed.pathname}/`;
  return `${parsed.origin}${cleanPath}`;
}

function parentFolderUrl(baseUrl) {
  const parsed = new URL(baseUrl);
  const trimmed = parsed.pathname.replace(/\/$/, "");
  const slashIdx = trimmed.lastIndexOf("/");
  if (slashIdx < 0) return null;
  const segment = trimmed.slice(slashIdx + 1);
  if (!segment) return null;
  return {
    parentBase: `${parsed.origin}${trimmed.slice(0, slashIdx + 1)}`,
    networkHint: segment,
  };
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

async function fetchPublicJson(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { mode: "cors", credentials: "omit", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    // A browser hides this header from scripts on another site. It only hands over the
    // response at all when the header allowed it, so a readable answer proves CORS works.
    const crossOrigin = typeof window !== "undefined" && new URL(url).origin !== window.location?.origin;
    const corsHeader = res.headers?.get?.("access-control-allow-origin") || (crossOrigin ? "allowed (read from another site)" : null);
    if (!res.ok) {
      return { ok: false, status: res.status, url, corsHeader, data: null, rawText: "", error: `HTTP ${res.status}` };
    }
    const rawText = typeof res.text === "function" ? await res.text() : JSON.stringify(await res.json());
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch (parseErr) {
      return { ok: false, status: res.status, url, corsHeader, data: null, rawText, error: `Invalid JSON: ${parseErr.message}` };
    }
    return { ok: true, status: res.status, url, corsHeader, data, rawText, error: null };
  } catch (err) {
    return { ok: false, status: 0, url, corsHeader: null, data: null, rawText: "", error: err?.message || "Network error" };
  }
}

function buildConformanceChecks({ base, manifestRes, manifest, networks, bridge, secretHits }) {
  const checks = [];
  const isHttps = base.startsWith("https://");
  checks.push({
    id: "S2",
    label: "HTTPS Origin",
    status: isHttps ? "pass" : "warn",
    detail: isHttps ? "Served over HTTPS." : "Non-HTTPS URL (acceptable only for local testing).",
  });
  checks.push({
    id: "M1",
    label: "Public Manifest JSON",
    status: manifestRes.ok && isPlainObject(manifest) ? "pass" : "fail",
    detail: manifestRes.ok ? "agent-manifest.json parsed cleanly." : manifestRes.error || "Manifest unavailable.",
  });
  checks.push({
    id: "M2",
    label: "Manifest CORS",
    status: manifestRes.corsHeader ? "pass" : "warn",
    detail: manifestRes.corsHeader
      ? `Access-Control-Allow-Origin: ${manifestRes.corsHeader}`
      : "No CORS header exposed (same-origin browser fetch may omit ACAO; verify cross-origin).",
  });
  checks.push({
    id: "M5",
    label: "Peer Policy",
    status: isPlainObject(manifest.peer_policy) ? "pass" : "warn",
    detail: manifest.peer_policy?.mode ? `mode: "${manifest.peer_policy.mode}"` : "No peer_policy object declared.",
  });

  const allNetsOk = networks.length > 0 && networks.every((n) => n.ok);
  const allFrontMatch = networks.length > 0 && networks.every((n) => n.agents.some((a) => a.name === n.frontMan));
  checks.push({
    id: "N1/N6",
    label: "Network & Front Agent",
    status: allNetsOk && allFrontMatch ? "pass" : "fail",
    detail: allNetsOk && allFrontMatch
      ? `${networks.length} network(s) loaded with valid front_man.`
      : "One or more networks failed to load or front_man was missing.",
  });

  const grounded = (manifest.actions?.agentTools?.length || 0) > 0 || networks.some((n) => n.actionBindings.length > 0);
  checks.push({
    id: "N10",
    label: "Grounded Capabilities",
    status: grounded ? "pass" : "warn",
    detail: grounded
      ? `${manifest.actions?.agentTools?.length || 0} declared website action(s).`
      : "No website actions declared in manifest.",
  });

  checks.push({
    id: "F1",
    label: "No Public Secret Leaks",
    status: secretHits.length === 0 ? "pass" : "fail",
    detail: secretHits.length === 0 ? "No API key patterns found in public artifacts." : `Potential key pattern detected in: ${secretHits.join(", ")}`,
  });

  checks.push({
    id: "Bridge",
    label: "Cross-Origin Action Bridge",
    status: bridge?.ok ? "pass" : "warn",
    detail: bridge?.ok ? "bridge/agent-manifest.json reachable on publishing origin." : bridge?.error || "No action bridge declared.",
  });

  return checks;
}

/**
 * Inspect any Open Agentic Website URL (site, page, or Spec §3.2 network URL)
 * and summarize its MVP 0.3 artifacts, agent topology, and pre-flight conformance checks.
 */
export async function inspectAgentSite(siteUrl, { fetchImpl = globalThis.fetch } = {}) {
  let base = normalizeBaseUrl(siteUrl);
  let manifestUrl = new URL("agent-manifest.json", base).href;
  let manifestRes = await fetchPublicJson(manifestUrl, fetchImpl);
  let requestedNetwork = null;

  // Spec §3.2 network URL fallback: https://host/site/<networkName>
  if (!manifestRes.ok) {
    const parent = parentFolderUrl(base);
    if (parent) {
      const parentManifestUrl = new URL("agent-manifest.json", parent.parentBase).href;
      const parentRes = await fetchPublicJson(parentManifestUrl, fetchImpl);
      if (parentRes.ok && isPlainObject(parentRes.data) && Array.isArray(parentRes.data.networks)) {
        const match = parentRes.data.networks.find((n) => n && n.name === parent.networkHint);
        if (match) {
          base = parent.parentBase;
          manifestUrl = parentManifestUrl;
          manifestRes = parentRes;
          requestedNetwork = parent.networkHint;
        }
      }
    }
  }

  if (!manifestRes.ok || !isPlainObject(manifestRes.data)) {
    throw new Error(`Could not load a valid JSON object from agent-manifest.json (${manifestRes.error || "invalid payload"}) at ${manifestUrl}`);
  }

  const manifest = manifestRes.data;
  const secretHits = [];
  if (SECRET_PATTERN.test(manifestRes.rawText)) secretHits.push("agent-manifest.json");

  const [linksRes, mcpRes, wkDeployRes, wkAgentRes] = await Promise.all([
    fetchPublicJson(new URL("links.json", base).href, fetchImpl),
    fetchPublicJson(new URL("agent-mcp.json", base).href, fetchImpl),
    fetchPublicJson(new URL(".well-known/nsdeploy.json", base).href, fetchImpl),
    fetchPublicJson(new URL(".well-known/nsdeploy-agent.json", base).href, fetchImpl),
  ]);

  const rawNetworks = Array.isArray(manifest.networks) ? manifest.networks.slice(0, MAX_NETWORKS) : [];
  const filteredEntries = requestedNetwork ? rawNetworks.filter((n) => n?.name === requestedNetwork) : rawNetworks;

  const networks = [];
  for (const entry of filteredEntries) {
    if (!isPlainObject(entry) || typeof entry.name !== "string") continue;
    let netUrl;
    try {
      netUrl = assertHttpUrl(entry.hocon || `./${entry.name}.network.json`, base).href;
    } catch (err) {
      networks.push({
        name: entry.name,
        frontMan: entry.front_man || null,
        description: entry.description || "",
        url: null,
        ok: false,
        corsHeader: null,
        error: err.message,
        agentCount: 0,
        agents: [],
        actionBindings: [],
      });
      continue;
    }
    const netRes = await fetchPublicJson(netUrl, fetchImpl);
    if (netRes.ok && SECRET_PATTERN.test(netRes.rawText)) secretHits.push(entry.name);
    const tools = Array.isArray(netRes.data?.tools) ? netRes.data.tools : [];
    const agents = tools
      .filter((t) => isPlainObject(t) && Boolean(t.instructions) && !t.class && !t.toolbox)
      .map((t) => ({
        name: String(t.name || ""),
        role: t.name === entry.front_man ? "front_agent" : "specialist",
        subTools: Array.isArray(t.tools) ? t.tools.map(String) : [],
      }));
    const actionBindings = tools
      .filter((t) => isPlainObject(t) && (!t.instructions || Boolean(t.class) || Boolean(t.toolbox)))
      .map((t) => String(t.name || ""));
    networks.push({
      name: entry.name,
      frontMan: entry.front_man || null,
      description: entry.description || "",
      url: netUrl,
      ok: netRes.ok,
      corsHeader: netRes.corsHeader,
      error: netRes.error,
      agentCount: agents.length,
      agents,
      actionBindings,
    });
  }

  let bridge = null;
  if (typeof manifest.actions?.bridge === "string") {
    try {
      const baseOrigin = new URL(base).origin;
      const bridgeParsed = assertHttpUrl(manifest.actions.bridge, base);
      if (bridgeParsed.origin !== baseOrigin) {
        throw new Error("Action bridge must belong to the publishing site's origin.");
      }
      const bridgePageUrl = bridgeParsed.href;
      const bridgeManifestUrl = new URL("agent-manifest.json", bridgePageUrl).href;
      const bridgeRes = await fetchPublicJson(bridgeManifestUrl, fetchImpl);
      bridge = {
        bridgePageUrl,
        bridgeManifestUrl,
        ok: bridgeRes.ok && isPlainObject(bridgeRes.data),
        corsHeader: bridgeRes.corsHeader,
        error: bridgeRes.error,
        manifest: bridgeRes.data,
      };
    } catch (err) {
      bridge = {
        bridgePageUrl: null,
        bridgeManifestUrl: null,
        ok: false,
        corsHeader: null,
        error: err.message,
        manifest: null,
      };
    }
  }

  const conformanceChecks = buildConformanceChecks({
    base,
    manifestRes,
    manifest,
    networks,
    bridge,
    secretHits,
  });

  return {
    base,
    requestedNetwork,
    brand: typeof manifest.brand === "string" && manifest.brand.trim() ? manifest.brand.trim() : "(unnamed)",
    manifestUrl,
    manifestCors: manifestRes.corsHeader,
    directByok: Boolean(manifest.deployment?.direct_byok),
    selfContainedRuntime: Boolean(manifest.deployment?.self_contained_runtime),
    byokRouter: manifest.llm_router?.byok_router || manifest.llm_router?.base_url || null,
    declaredTools: Array.isArray(manifest.actions?.agentTools) ? manifest.actions.agentTools.map(String) : [],
    linksOk: linksRes.ok,
    links: linksRes.data,
    wellKnown: {
      nsdeploy: wkDeployRes.ok,
      nsdeployAgent: wkAgentRes.ok,
      agentMcp: mcpRes.ok,
    },
    networks,
    bridge,
    conformanceChecks,
  };
}

/**
 * Connect to a remote Open Agentic Website's action bridge in a browser via
 * hidden iframe + nsdeploy-actions-v1 MessageChannel handshake in a SINGLE connection,
 * list exposed actions, and optionally execute one read-only action.
 */
export async function queryRemoteActionBridge(
  bridgeUrl,
  { actionName = null, autoRunFirstRead = false, args = {}, timeoutMs = 10000 } = {}
) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("queryRemoteActionBridge must run in a browser environment.");
  }
  const parsed = assertHttpUrl(bridgeUrl);
  const targetOrigin = parsed.origin;

  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.title = "Open Agentic Web Inspector Bridge Frame";
  frame.referrerPolicy = "no-referrer";
  frame.sandbox = "allow-scripts allow-same-origin";
  frame.src = parsed.href;

  let port = null;
  let seq = 0;
  const cleanup = () => {
    try { port?.close(); } catch { /* ignore */ }
    frame.remove();
  };

  try {
    port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        window.removeEventListener("message", onMessage);
        reject(new Error("Timed out waiting for nsdeploy-actions-v1 bridge handshake."));
      }, timeoutMs);

      function onMessage(event) {
        if (
          event.source !== frame.contentWindow ||
          event.origin !== targetOrigin ||
          event.data?.protocol !== ACTION_PROTOCOL ||
          event.data?.type !== "ready"
        ) {
          return;
        }
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        const channel = new MessageChannel();
        frame.contentWindow.postMessage(
          { protocol: ACTION_PROTOCOL, type: "connect" },
          targetOrigin,
          [channel.port2]
        );
        channel.port1.start();
        resolve(channel.port1);
      }

      window.addEventListener("message", onMessage);
      document.body.append(frame);
    });

    const rpc = (type, payload = {}) =>
      new Promise((resolve, reject) => {
        const id = ++seq;
        const handler = ({ data }) => {
          if (data?.id !== id) return;
          clearTimeout(timer);
          port.removeEventListener("message", handler);
          if (data.ok) resolve(data.value);
          else reject(new Error(data.error || "Bridge RPC failed"));
        };
        const timer = setTimeout(() => {
          port.removeEventListener("message", handler);
          reject(new Error(`Bridge RPC '${type}' timed out.`));
        }, timeoutMs);
        port.addEventListener("message", handler);
        port.postMessage({ ...payload, id, type });
      });

    const rawCatalog = await rpc("catalog");
    if (!Array.isArray(rawCatalog)) {
      throw new Error("Remote bridge returned an invalid action catalog (expected array).");
    }

    let chosenName = actionName;
    if (!chosenName && autoRunFirstRead) {
      const zeroArgRead = rawCatalog.find(
        (item) => item && item.effect === "read" && !(item.inputSchema?.required?.length)
      );
      if (zeroArgRead) chosenName = zeroArgRead.name;
    }

    let result = null;
    if (chosenName) {
      const match = rawCatalog.find((item) => item && item.name === chosenName);
      if (!match) {
        throw new Error(`Action '${chosenName}' is not exposed by this bridge.`);
      }
      if (match.effect !== "read") {
        throw new Error(`Refusing to auto-execute non-read action '${chosenName}' (effect: ${match.effect}).`);
      }
      result = await rpc("execute", {
        name: chosenName,
        args,
        requestId: `oaw-inspector-${Date.now()}-${seq}`,
        slyData: {},
      });
    }

    return { bridgeUrl: parsed.href, catalog: rawCatalog, actionName: chosenName, result };
  } finally {
    cleanup();
  }
}

export function formatMarkdownAudit(report) {
  const lines = [
    `# Open Agentic Web Audit Report - ${report.brand}`,
    "",
    `- **Site Base:** ${report.base}`,
    `- **Manifest:** ${report.manifestUrl}`,
    `- **BYOK Router:** ${report.byokRouter || "(none)"}`,
    `- **Networks:** ${report.networks.length} | **Declared Tools:** ${report.declaredTools.join(", ") || "(none)"}`,
    "",
    "## Pre-Flight Conformance Checks",
    "| Check | Status | Detail |",
    "| --- | --- | --- |",
    ...report.conformanceChecks.map((c) => `| ${c.id} ${c.label} | ${c.status.toUpperCase()} | ${c.detail} |`),
  ];
  return lines.join("\n");
}

// Optional zero-dependency Node.js CLI: `node tools/oaw-inspector.mjs <https://site-url>`
if (typeof process !== "undefined" && process.argv?.[1]) {
  const entryHref = new URL(`file://${process.argv[1].replace(/\\/g, "/")}`).href;
  if (import.meta.url.toLowerCase() === entryHref.toLowerCase()) {
    const target = process.argv[2];
    if (!target) {
      console.error("Usage: node tools/oaw-inspector.mjs <open-agentic-site-url>");
      process.exit(2);
    }
    inspectAgentSite(target)
      .then((report) => {
        console.log(formatMarkdownAudit(report));
        if (report.conformanceChecks.some((check) => check.status === "fail")) process.exitCode = 1;
      })
      .catch((err) => {
        console.error(`Error: ${err.message}`);
        process.exit(1);
      });
  }
}
