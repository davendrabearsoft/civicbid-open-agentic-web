// Drives the real pages in Chrome, with a scripted stand-in for the AI model:
//   npm run test:browser          (set CHROME to Chrome's path if it isn't found)
// The site is served on two ports, so the inspector calls the bridge from another origin.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync, statSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = process.env.CHROME || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find(existsSync);
if (!CHROME) throw new Error("Chrome was not found. Set CHROME to its path.");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = process.env.SHOTS; // a folder for screenshots, if wanted
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function serve() {
  const server = createServer((request, response) => {
    let file = path.join(ROOT, path.normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!file.startsWith(ROOT) || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": `${TYPES[path.extname(file)] || "text/plain"}; charset=utf-8`, "Access-Control-Allow-Origin": "*" });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

/** Runs in the page in place of the AI provider, and keeps what it was sent. */
function fakeModel() {
  const real = window.fetch;
  window.modelCalls = [];
  window.fetch = async (input, init) => {
    if (!String(input?.url || input).startsWith("https://api.otari.ai/")) return real(input, init);
    const { messages, tools = [] } = JSON.parse(init.body);
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const last = messages.findLastIndex((m) => m.role === "user");
    const user = messages[last].content;
    const results = messages.slice(last).filter((m) => m.role === "tool").map((m) => m.content);
    window.modelCalls.push({ system, user, results, tools: tools.map((t) => t.function.name) });
    const call = (name, args) => ({ tool_calls: [{ index: 0, id: `c${window.modelCalls.length}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] });
    let delta;
    if (/scope request specialist/.test(system)) {
      const version = (results[0] || "").match(/"version\W+(\d+)/)?.[1];
      delta = !results.length ? call("website_get_catalog_state", {})
        : results.length === 1 ? call("website_submit_scope_request", { agencyOrOrg: "Example Parish Library", contactName: "Jane Doe", contactEmail: "jane.doe@example.gov", expectedVersion: Number(version) })
          : { content: `Reviewer: ${results[1]}` };
    } else if (/prepare/.test(user)) {
      delta = results.length ? { content: `Done. ${results[0]}` } : call("compliance_reviewer", { request: user });
    } else {
      delta = results.length ? { content: `Added. ${results[0]}` } : call("website_add_scope_package", { packageId: "wcag-508-remediation", sprints: 1 });
    }
    const chunk = (d, finish = null) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", choices: [{ index: 0, delta: d, finish_reason: finish }] })}\n\n`;
    return new Response(`${chunk({ role: "assistant", ...delta })}${chunk({}, delta.tool_calls ? "tool_calls" : "stop")}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  };
}

const servers = await Promise.all([serve(), serve()]);
const [here, elsewhere] = servers.map((server) => `http://127.0.0.1:${server.address().port}/`);
const profile = mkdtempSync(path.join(tmpdir(), "civicbid-"));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
let failure = null;
try {
  let targets;
  for (let i = 0; i < 80 && !targets; i += 1) targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json(), () => sleep(150));
  const socket = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  const waiting = new Map();
  const errors = [];
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); }
    else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(`${m.params.entry.text} ${m.params.entry.url || ""}`);
  };
  const send = (method, params = {}) => new Promise((resolve) => { waiting.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const { result, error } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (error || result.exceptionDetails) throw new Error(`${expression.slice(0, 90)}: ${error?.message || result.exceptionDetails.exception?.description}`);
    return result.result.value;
  };
  const until = async (expression, what) => {
    for (const end = Date.now() + 8000; Date.now() < end; await sleep(80)) if (await run(expression)) return;
    throw new Error(`Waited too long for ${what}. Page: ${await run("(document.querySelector('#ns-msgs') || document.body).innerText.slice(-500)")}`);
  };
  const text = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).innerText`);
  const click = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  const shot = async (name) => {
    if (SHOTS) writeFileSync(path.join(SHOTS, `${name}.jpg`), Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 90 })).result.data, "base64"));
  };
  const say = (words) => run(`(() => { const box = document.querySelector("#ns-input"); box.value = ${JSON.stringify(words)}; box.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#ns-send").click(); })()`);
  await Promise.all(["Runtime.enable", "Page.enable", "Log.enable"].map((m) => send(m)));
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `if (top === window) (${fakeModel})()` });

  // 1. By hand, with no AI key.
  await size(1568, 725);
  await send("Page.navigate", { url: here });
  await until(`/needs your own AI provider key/.test(document.querySelector("#assistant-status")?.textContent)`, "the assistant to load");
  await click('[data-add-pkg="wcag-508-remediation"]');
  assert.match(await text("#bundle-thresholds"), /Federal micro-purchase \(up to \$15,000\)/);
  await shot("01-civicbid-hero-and-catalog");
  await click('[data-add-pkg="legacy-api-bridge"]');
  assert.match(await text("#bundle-thresholds"), /Over the \$15,000 federal micro-purchase limit[^]*no quotes required \(up to \$30,000\)/);
  await click(".btn-submit[type=submit]");
  assert.equal(await run("document.activeElement.id"), "input-org", "the first empty field gets the focus");
  await run(`(() => { for (const [id, v] of [["input-org", "Example Parish"], ["input-name", "Jane Doe"], ["input-email", "jane.doe@example.gov"]]) document.getElementById(id).value = v; document.querySelector(".btn-submit[type=submit]").click(); })()`);
  assert.match(await text("#latest-receipt"), /Scope request ready \(SOW-\d{4}-\w{6}\)[^]*Nothing has been sent yet/);
  assert.match(decodeURIComponent(await run(`document.querySelector(".receipt-mail").href`)), /^mailto:davendra@bearsoft\.org[^]*Example Parish[^]*\$18,500/);
  console.log("ok  build a bundle, see the limits, and get a request to email, with no AI key");

  // 1b. The guided demo runs the real agents with no key, then gives the page back.
  const mine = await text("#latest-receipt");
  await click('[data-add-pkg="m365-power-sprint"]');
  const answered = (n, what) => until(`document.querySelectorAll(".demo-answer").length === ${n} && document.querySelector("#demo-next").getAttribute("aria-disabled") === "false"`, what);
  const lastAnswer = () => run(`[...document.querySelectorAll(".demo-answer")].at(-1).innerText`);
  await run("scrollTo(0, 0)");
  await click("#demo-next");
  await answered(1, "the demo's first answer");
  assert.match(await lastAnswer(), /3 packages fit[^]*\$5,500[^]*\$6,500[^]*\$7,500[^]*under the \$15,000/);
  assert.equal(await run(`document.querySelector("#demo-notice").hidden`), false);
  await click("#demo-next");
  await answered(2, "the demo's second answer");
  assert.match(await lastAnswer(), /I added Section 508[^]*The bundle totals \$6,500/);
  assert.match(await text("#bundle-items"), /Accessibility Remediation/);
  assert.equal(await run(`document.querySelectorAll(".demo-trail .by-reviewer").length`), 1, "the reviewer made the limit check");
  await shot("00-guided-demo");
  await click(".btn-submit[type=submit]");
  assert.match(await text("#form-feedback"), /End the demo first/);
  for (const [button, says] of [["decline", /You chose not to go ahead/], ["confirm", /Request SOW-\d{4}-\w{6} is ready for \$6,500/]]) {
    const n = await run(`document.querySelectorAll(".demo-answer").length`);
    await click("#demo-next");
    await until(`Boolean(document.querySelector("dialog[open] .assistant-${button}"))`, "the demo's confirmation");
    assert.match(await text("dialog[open]"), /made-up details from the demo[^]*Example Parish Library/);
    await click("[data-demo-end]"); // Does nothing while the demo is busy.
    await click(`dialog[open] .assistant-${button}`);
    await answered(n + 1, "the demo's answer after the dialog");
    assert.match(await lastAnswer(), says);
  }
  assert.match(await text("#latest-receipt"), /Demo request ready[^]*cannot be sent/);
  assert.equal(await run(`document.querySelector(".receipt-mail")`), null);
  await click("[data-demo-end]");
  assert.equal(await text("#latest-receipt"), mine);
  assert.match(await text("#bundle-items"), /M365/);
  assert.doesNotMatch(await text("#bundle-items"), /Accessibility/);
  assert.equal(await run("window.modelCalls.length"), 0, "the demo contacts no AI provider");
  await click("#btn-clear-bundle");
  console.log("ok  the guided demo runs both agents with no key, and gives the visitor's bundle back");

  // 2. The assistant changes the same bundle. The status line follows the key.
  await run(`(() => { const key = document.querySelector("#ns-key"); key.value = "otk_test_only"; for (const e of ["input", "change"]) key.dispatchEvent(new Event(e, { bubbles: true })); document.querySelector("#ns-apply").click(); })()`);
  await until(`/Assistant ready/.test(document.querySelector("#assistant-status").textContent)`, "the status to change once a key is saved");
  await say("Add one Section 508 sprint");
  await until(`/Accessibility Remediation/.test(document.querySelector("#bundle-items").textContent)`, "the assistant to change the bundle on the page");
  await until(`/Added\\./.test(document.querySelector("#ns-msgs").innerText)`, "the first answer");
  await run(`document.querySelector("#assistant-live-bundle").scrollIntoView()`);
  await shot("02-civicbid-agent-chat-and-actions");
  const offered = await run("window.modelCalls[0].tools");
  assert.equal(offered.includes("website_submit_scope_request"), false, "the front agent can't prepare requests itself");
  console.log("ok  the assistant changes the bundle on the page");

  // 3. Declining does nothing, and confirming makes the request.
  const before = await text("#latest-receipt");
  await say("Please prepare a scope request for Example Parish Library");
  await until(`Boolean(document.querySelector("dialog[open] .assistant-decline"))`, "the confirmation dialog");
  assert.match(await text("dialog[open]"), /Example Parish Library[^]*\$6,500/);
  await shot("03-civicbid-confirmation");
  await click("dialog[open] .assistant-decline");
  await until(`/Done\\./.test(document.querySelector("#ns-msgs").innerText)`, "the answer after declining");
  assert.equal(await text("#latest-receipt"), before);
  assert.match(await text("#bundle-items"), /Accessibility Remediation/);
  await say("Yes, prepare it now");
  await until(`Boolean(document.querySelector("dialog[open] .assistant-confirm"))`, "the second dialog");
  await click("dialog[open] .assistant-confirm");
  await until(`/Example Parish Library/.test(document.querySelector("#latest-receipt").innerText)`, "the receipt");
  assert.match(await run("window.modelCalls.at(-1).results.at(-1) || ''"), /sentToVendor|has not sent|Reviewer/);
  console.log("ok  a request is made only after the visitor confirms it");

  // 4. The first question the page reads out later must not carry the earlier form's contact details.
  await say("Add one Section 508 sprint again");
  await until(`window.modelCalls.at(-1).user.includes("again") && window.modelCalls.at(-1).results.length > 0`, "the last answer");
  assert.equal(await run(`import("./script.js").then((m) => JSON.stringify(m.CivicBidApp.page.getState()).includes("jane.doe"))`), false);

  // 5. No sideways scrolling, and nothing past the margin, on a phone.
  await size(390, 844);
  await sleep(300);
  const past = `[...document.querySelectorAll("main .pkg-card, main .bundle-panel, main .assistant, main .demo, main .inspector-card")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth - 15 || r.left < 15; }).length`;
  assert.equal(await run("document.documentElement.scrollWidth"), 390);
  assert.equal(await run(past), 0);
  await run("scrollTo(0, 0)");
  await shot("phone-home");
  await send("Page.navigate", { url: `${here}inspector.html?site=${encodeURIComponent(elsewhere)}` });
  await until(`/Inspected CivicBid/.test(document.querySelector("#status")?.textContent)`, "the inspector");
  assert.equal(await run("document.documentElement.scrollWidth"), 390);
  assert.equal(await run(past), 0);
  await shot("phone-inspector");
  console.log("ok  both pages fit a phone");

  // 6. The inspector reads and calls the site from a different origin.
  await size(1568, 725);
  assert.match(await run(`[...document.querySelectorAll(".check-item")].find((e) => /M2/.test(e.textContent)).textContent`), /PASS/);
  await shot("04-oaw-inspector-discovery");
  await click("#btn-bridge");
  await until(`/executed 'get_catalog_state' live/.test(document.querySelector("#status").textContent)`, "the bridge call");
  assert.match(await text("#bridge-out"), /"uei": "JTRCK2RAKGM8"/);
  await run(`(() => { const s = document.querySelector("#bridge-action-select"); s.value = "evaluate_procurement_fit"; s.dispatchEvent(new Event("change", { bubbles: true })); document.querySelector("#btn-run-action").click(); })()`);
  await until(`/Executed 'evaluate_procurement_fit'/.test(document.querySelector("#status").textContent)`, "the second bridge call");
  assert.match(await text("#bridge-out"), /"matchingCount": 3/);
  await run(`document.querySelector("#bridge-heading").scrollIntoView()`);
  await shot("05-oaw-inspector-live-bridge");
  console.log("ok  the inspector calls the site's public actions from another origin");

  assert.deepEqual(errors, []);
  console.log("ok  no errors in the browser console");
} catch (error) {
  failure = error;
} finally {
  const gone = new Promise((resolve) => chrome.once("exit", resolve));
  chrome.kill();
  await gone;
  for (const server of servers) { server.close(); server.closeAllConnections(); }
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
}
if (failure) { console.error(failure); process.exit(1); }
