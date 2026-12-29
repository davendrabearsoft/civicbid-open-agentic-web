/**
 * Open Agentic Web (MVP 0.3) Site Discovery & Action Bridge Inspector
 * MIT License — BearSoft LLC (Reusable community utility built for the Open Agentic Web Challenge)
 *
 * Zero-dependency ES module usable in both modern browsers and Node.js 22+.
 * Discovers an Open Agentic Website's manifest, network topology, links, and
 * cross-origin action bridge, and invokes public read actions over nsdeploy-actions-v1.
 */

const ACTION_PROTOCOL = "nsdeploy-actions-v1";

function normalizeBaseUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Site URL must use http:// or https://");
  }
  const cleanPath = parsed.pathname.endsWith("/")
    ? parsed.pathname
    : parsed.pathname.match(/\.[a-z0-9]+$/i)
      ? parsed.pathname.replace(/[^/]+$/, "")
      : `${parsed.pathname}/`;
  return `${parsed.origin}${cleanPath}`;
}

async function fetchJson(url, fetchImpl) {
  const res = await fetchImpl(url, { mode: "cors" });
  const corsHeader = res.headers?.get?.("access-control-allow-origin") || null;
  if (!res.ok) {
    return { ok: false, status: res.status, url, corsHeader, data: null };
  }
  const data = await res.json();
  return { ok: true, status: res.status, url, corsHeader, data };
}

/**
 * Inspect any Open Agentic Website URL and summarize its MVP 0.3 artifacts.
 */
export async function inspectAgentSite(siteUrl, { fetchImpl = globalThis.fetch } = {}) {
  const base = normalizeBaseUrl(siteUrl);
  const manifestUrl = new URL("agent-manifest.json", base).href;
  const manifestRes = await fetchJson(manifestUrl, fetchImpl);
  if (!manifestRes.ok) {
    throw new Error(`Could not fetch agent-manifest.json (HTTP ${manifestRes.status}) at ${manifestUrl}`);
  }

  const manifest = manifestRes.data;
  const linksUrl = new URL("links.json", base).href;
  const linksRes = await fetchJson(linksUrl, fetchImpl);

  const networks = [];
  for (const entry of manifest.networks || []) {
    const netUrl = new URL(entry.hocon || `./${entry.name}.network.json`, base).href;
    const netRes = await fetchJson(netUrl, fetchImpl);
    const tools = Array.isArray(netRes.data?.tools) ? netRes.data.tools : [];
    const agents = tools
      .filter((t) => Boolean(t.instructions))
      .map((t) => ({
        name: t.name,
        role: t.name === entry.front_man ? "front_agent" : "specialist",
        subTools: Array.isArray(t.tools) ? t.tools : [],
      }));
    const actionBindings = tools
      .filter((t) => !t.instructions)
      .map((t) => t.name);
    networks.push({
      name: entry.name,
      frontMan: entry.front_man,
      description: entry.description || "",
      url: netUrl,
      ok: netRes.ok,
      corsHeader: netRes.corsHeader,
      agentCount: agents.length,
      agents,
      actionBindings,
    });
  }

  let bridge = null;
  if (manifest.actions?.bridge) {
    const bridgePageUrl = new URL(manifest.actions.bridge, base).href;
    const bridgeManifestUrl = new URL("agent-manifest.json", bridgePageUrl).href;
    const bridgeRes = await fetchJson(bridgeManifestUrl, fetchImpl);
    bridge = {
      bridgePageUrl,
      bridgeManifestUrl,
      ok: bridgeRes.ok,
      corsHeader: bridgeRes.corsHeader,
      manifest: bridgeRes.data,
    };
  }

  return {
    base,
    brand: manifest.brand || "(unnamed)",
    manifestUrl,
    manifestCors: manifestRes.corsHeader,
    directByok: Boolean(manifest.deployment?.direct_byok),
    selfContainedRuntime: Boolean(manifest.deployment?.self_contained_runtime),
    byokRouter: manifest.llm_router?.byok_router || manifest.llm_router?.base_url || null,
    declaredTools: manifest.actions?.agentTools || [],
    linksOk: linksRes.ok,
    links: linksRes.data,
    networks,
    bridge,
  };
}

/**
 * Connect to a remote Open Agentic Website's action bridge in a browser via
 * hidden iframe + nsdeploy-actions-v1 MessageChannel handshake, inspect its
 * public action catalog, and optionally execute a read-only action.
 */
export async function queryRemoteActionBridge(bridgeUrl, { actionName = null, args = {}, timeoutMs = 10000 } = {}) {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("queryRemoteActionBridge must run in a browser environment.");
  }
  const targetOrigin = new URL(bridgeUrl).origin;
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.title = "Open Agentic Web Inspector Bridge Frame";
  frame.sandbox = "allow-scripts allow-same-origin";
  frame.src = bridgeUrl;

  let port = null;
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
        const id = Math.floor(Math.random() * 1e9) + 1;
        const timer = setTimeout(() => reject(new Error(`Bridge RPC '${type}' timed out.`)), timeoutMs);
        const handler = ({ data }) => {
          if (data?.id !== id) return;
          clearTimeout(timer);
          port.removeEventListener("message", handler);
          if (data.ok) resolve(data.value);
          else reject(new Error(data.error || "Bridge RPC failed"));
        };
        port.addEventListener("message", handler);
        port.postMessage({ ...payload, id, type });
      });

    const catalog = await rpc("catalog");
    let result = null;
    if (actionName) {
      const match = catalog.find((item) => item.name === actionName);
      if (!match) {
        throw new Error(`Action '${actionName}' is not exposed by this bridge.`);
      }
      if (match.effect !== "read") {
        throw new Error(`Refusing to auto-execute non-read action '${actionName}' (effect: ${match.effect}).`);
      }
      result = await rpc("execute", {
        name: actionName,
        args,
        requestId: `oaw-inspector-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        slyData: {},
      });
    }

    return { bridgeUrl, catalog, actionName, result };
  } finally {
    cleanup();
  }
}
