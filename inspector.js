import {
  formatMarkdownAudit,
  inspectAgentSite,
  normalizeBaseUrl,
  queryRemoteActionBridge,
} from "./tools/oaw-inspector.mjs";

const formEl = document.getElementById("inspect-form");
const urlInput = document.getElementById("site-url");
const statusEl = document.getElementById("status");
const summaryEl = document.getElementById("summary");
const conformanceGrid = document.getElementById("conformance-grid");
const topologyGrid = document.getElementById("topology-grid");
const inspectOut = document.getElementById("inspect-out");
const bridgeControls = document.getElementById("bridge-controls");
const bridgeActionSelect = document.getElementById("bridge-action-select");
const bridgeActionDesc = document.getElementById("bridge-action-desc");
const bridgeArgsInput = document.getElementById("bridge-args");
const bridgeOut = document.getElementById("bridge-out");
const btnInspect = document.getElementById("btn-inspect");
const btnBridge = document.getElementById("btn-bridge");
const btnCopyAudit = document.getElementById("btn-copy-audit");
const btnRunAction = document.getElementById("btn-run-action");

const params = new URLSearchParams(window.location.search);
const initialSite = params.get("site") || new URL("./", window.location.href).href;
urlInput.value = initialSite;

let lastReport = null;
let lastCatalog = [];
let busy = false;

function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function setBusy(state) {
  busy = state;
  btnInspect.disabled = state;
  btnBridge.disabled = state;
  btnRunAction.disabled = state;
  btnCopyAudit.disabled = state || !lastReport;
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? "inspector-status error" : "inspector-status";
  statusEl.setAttribute("role", isError ? "alert" : "status");
}

function makePill(text, tone = "") {
  const span = document.createElement("span");
  span.className = tone ? `pill ${tone}` : "pill";
  span.textContent = text;
  return span;
}

function clearVisualOutputs() {
  summaryEl.replaceChildren();
  conformanceGrid.replaceChildren();
  topologyGrid.replaceChildren();
  bridgeControls.hidden = true;
  lastCatalog = [];
}

function renderReport(report) {
  summaryEl.replaceChildren(
    makePill(`Brand: ${report.brand}`, "ok"),
    makePill(`Networks: ${report.networks.length}`, report.networks.length > 0 ? "ok" : "fail"),
    makePill(`Direct BYOK: ${report.directByok}`, report.directByok ? "ok" : "warn"),
    makePill(`Self-Contained Runtime: ${report.selfContainedRuntime}`, report.selfContainedRuntime ? "ok" : "warn"),
    makePill(`Action Bridge: ${report.bridge?.ok ? "Ready" : "Not Found"}`, report.bridge?.ok ? "ok" : "warn")
  );

  const checkCards = report.conformanceChecks.map((check) => {
    const card = document.createElement("div");
    card.className = "check-item";
    const head = document.createElement("div");
    head.className = "check-item-head";
    const title = document.createElement("strong");
    title.textContent = `${check.id}: ${check.label}`;
    const badge = makePill(check.status.toUpperCase(), check.status === "pass" ? "ok" : check.status);
    head.append(title, badge);
    const detail = document.createElement("div");
    detail.className = "muted small";
    detail.textContent = check.detail;
    card.append(head, detail);
    return card;
  });
  conformanceGrid.replaceChildren(...checkCards);

  const topoCards = [];
  for (const net of report.networks) {
    for (const agent of net.agents) {
      const card = document.createElement("div");
      card.className = "topology-card";
      const head = document.createElement("div");
      head.className = "check-item-head";
      const name = document.createElement("strong");
      name.textContent = agent.name;
      const role = makePill(agent.role === "front_agent" ? "Front Agent" : "Specialist", agent.role === "front_agent" ? "ok" : "");
      head.append(name, role);
      const toolsLine = document.createElement("div");
      toolsLine.className = "muted small";
      toolsLine.textContent = `Tools: ${agent.subTools.length ? agent.subTools.join(", ") : "(none)"}`;
      card.append(head, toolsLine);
      topoCards.push(card);
    }
  }
  topologyGrid.replaceChildren(...topoCards);
  inspectOut.textContent = JSON.stringify(report, null, 2);
}

function defaultArgsForAction(action) {
  if (!action) return "{}";
  if (action.name === "evaluate_procurement_fit") {
    return JSON.stringify({ maxBudgetUsd: 10000, requireSection508: true }, null, 2);
  }
  return "{}";
}

function renderBridgeSelector(catalog, selectedName) {
  lastCatalog = catalog;
  if (!catalog.length) {
    bridgeControls.hidden = true;
    return;
  }
  bridgeControls.hidden = false;
  const opts = catalog.map((item) => {
    const opt = document.createElement("option");
    opt.value = item.name;
    opt.textContent = `${item.name} (${item.effect})`;
    if (item.name === selectedName) opt.selected = true;
    return opt;
  });
  bridgeActionSelect.replaceChildren(...opts);
  syncSelectedActionMeta();
}

function syncSelectedActionMeta() {
  const match = lastCatalog.find((a) => a.name === bridgeActionSelect.value);
  bridgeActionDesc.textContent = match ? `${match.description || ""}` : "";
  bridgeArgsInput.value = defaultArgsForAction(match);
  btnRunAction.disabled = busy || !match || match.effect !== "read";
}

async function runInspect() {
  if (busy) return;
  setBusy(true);
  setStatus("Inspecting Open Agentic Web files...");
  try {
    const report = await inspectAgentSite(urlInput.value.trim());
    lastReport = report;
    renderReport(report);
    setStatus(
      `Inspected ${report.brand} (${pluralize(report.networks.length, "network")}, ${pluralize(report.declaredTools.length, "declared tool")}).`
    );
  } catch (err) {
    lastReport = null;
    clearVisualOutputs();
    setStatus(`Inspection failed: ${err.message}`, true);
    inspectOut.textContent = err.message;
  } finally {
    setBusy(false);
  }
}

async function ensureFreshReport() {
  const inputUrl = urlInput.value.trim();
  let normalized = null;
  try {
    normalized = normalizeBaseUrl(inputUrl);
  } catch {
    normalized = null;
  }
  if (!lastReport || !normalized || lastReport.base !== normalized) {
    lastReport = await inspectAgentSite(inputUrl);
    renderReport(lastReport);
  }
}

async function runBridgeAuto() {
  if (busy) return;
  setBusy(true);
  setStatus("Connecting to nsdeploy-actions-v1 action bridge...");
  try {
    await ensureFreshReport();
    if (!lastReport.bridge?.bridgePageUrl) {
      throw new Error("Target site does not declare a valid same-origin actions.bridge in agent-manifest.json.");
    }
    const result = await queryRemoteActionBridge(lastReport.bridge.bridgePageUrl, {
      autoRunFirstRead: true,
    });
    renderBridgeSelector(result.catalog, result.actionName || result.catalog[0]?.name);
    bridgeOut.textContent = JSON.stringify(result, null, 2);
    setStatus(
      result.actionName
        ? `Connected to bridge (${pluralize(result.catalog.length, "exposed action")}) and executed '${result.actionName}' live.`
        : `Connected to bridge (${pluralize(result.catalog.length, "exposed action")}; select a read action below to run with arguments).`
    );
  } catch (err) {
    setStatus(`Bridge test failed: ${err.message}`, true);
    bridgeOut.textContent = err.message;
  } finally {
    setBusy(false);
  }
}

async function runSelectedBridgeAction() {
  if (busy || !lastReport?.bridge?.bridgePageUrl) return;
  setBusy(true);
  const chosen = bridgeActionSelect.value;
  setStatus(`Executing '${chosen}' over nsdeploy-actions-v1 bridge...`);
  try {
    let parsedArgs = {};
    const raw = bridgeArgsInput.value.trim();
    if (raw) {
      parsedArgs = JSON.parse(raw);
      if (!parsedArgs || typeof parsedArgs !== "object" || Array.isArray(parsedArgs)) {
        throw new Error("JSON arguments must be a JSON object.");
      }
    }
    const result = await queryRemoteActionBridge(lastReport.bridge.bridgePageUrl, {
      actionName: chosen,
      args: parsedArgs,
    });
    bridgeOut.textContent = JSON.stringify(result, null, 2);
    setStatus(`Executed '${chosen}' live over nsdeploy-actions-v1 bridge.`);
  } catch (err) {
    setStatus(`Action execution failed: ${err.message}`, true);
    bridgeOut.textContent = err.message;
  } finally {
    setBusy(false);
  }
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  runInspect();
});
btnBridge.addEventListener("click", runBridgeAuto);
btnRunAction.addEventListener("click", runSelectedBridgeAction);
bridgeActionSelect.addEventListener("change", syncSelectedActionMeta);

btnCopyAudit.addEventListener("click", async () => {
  if (!lastReport) return;
  try {
    await navigator.clipboard.writeText(formatMarkdownAudit(lastReport));
    setStatus("Copied Markdown conformance audit report to clipboard.");
  } catch {
    setStatus("Clipboard permission unavailable in this browser context.", true);
  }
});

runInspect();
