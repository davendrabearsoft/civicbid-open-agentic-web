# CivicBid Exchange — Open Agentic Public-Sector Capability & SOW Hub

> **Built for the Open Agentic Web Challenge (Cognizant AI Lab · MIT Project NANDA · Mozilla · AWS)** by **BearSoft LLC**

**CivicBid Exchange** is an Open Agentic Web (MVP Profile 0.3) static web application that turns public-sector software procurement capabilities, NAICS codes, SAM.gov/SDB/Louisiana Hudson certifications, and fixed-price sprint estimation into a **browser-executable, interoperable multi-agent network**.

---

## Key Open Agentic Web Capabilities

- **100% Client-Side Browser Execution (Zero Server Inference Cost):** Runs directly inside the visitor's browser using the Open Agentic Web reference runtime (`./runtime/`) with **Bring-Your-Own-Key (BYOK)** inference — supporting **Mozilla Otari**, **OpenAI**, **Anthropic**, **Google Gemini**, **OpenRouter**, **Groq**, and custom OpenAI-compatible routers.
- **2-Agent Declarative Neuro SAN Network (`civicbid_exchange.hocon` → `civicbid_exchange.network.json`):**
  1. `civicbid_assistant` (*Front Agent*): Grounded procurement advisor with CRUSE rich component rendering (`table`, `choice`, `form`, `chart`, `info`), orchestrating live catalog reads and SOW bundle updates.
  2. `compliance_reviewer` (*Specialist Agent*): Isolates federal/state set-aside threshold verification (`$10K` micro-purchase vs. `$250K` simplified acquisition) and the irreversible `website_submit_scope_request` action away from the front agent.
- **Shared Page & Agent State (`site-actions.js`):** Both the interactive catalog/SOW UI and the browser agents operate on the exact same `CivicBidApp.page` state:
  - `get_catalog_state` (`read`) — live vendor credentials (`UEI JTRCK2RAKGM8`, `CAGE 28XQ6`, `LA Hudson #32724`), 6 fixed-price sprints, bundle totals, and version.
  - `add_scope_package` (`write`, reversible) — adds sprints to the visible SOW bundle.
  - `update_scope_quantities` (`write`, reversible) — updates/removes sprint counts.
  - `submit_scope_request` (`irreversible`, human-confirmed) — validates `expectedVersion` and `expectedTotalUsd`, opens a custom accessible `<dialog>` showing exact packages, total estimate, and non-binding terms before executing.
- **Cross-Site Public Read Bridge (`bridge/bridge-actions.js`):** Shares `get_catalog_state` with `callerOrigins: ["*"]` and CORS headers (`_headers` / `vercel.json`), allowing **any other Open Agentic Website or visiting procurement agent** to discover and query CivicBid Exchange's catalog and certifications directly.

---

## Community Building Block: Open Agentic Web Inspector & Bridge Client

Built and shared under the MIT License for other Open Agentic Web developers:
- **`tools/oaw-inspector.mjs`** — Zero-dependency ES module (`inspectAgentSite` + `queryRemoteActionBridge`) that discovers any MVP 0.3 Open Agentic Website's manifest, multi-agent boundaries, links, and executes public read-only actions over the official `nsdeploy-actions-v1` `MessageChannel` protocol.
- **`inspector.html`** — Live interactive browser utility where anyone can enter an Open Agentic Web URL, audit its published artifacts, and invoke its cross-origin action bridge live.

---

## Live Deployment & GitHub Pages

- **Live Open Agentic Website:** `https://davendrabearsoft.github.io/civicbid-open-agentic-web/`
- **Live Bridge Inspector Tool:** `https://davendrabearsoft.github.io/civicbid-open-agentic-web/inspector.html`

---

## Local Testing & Official Stage 1 Conformance Check

```bash
# Run unit & action tests
npm test

# Serve locally with CORS headers (using Node 22+)
npx http-server -p 8080 --cors
```

---

## Static Hosting & CORS Headers

Deploy directly to **Netlify**, **Cloudflare Pages**, **Vercel**, or **GitHub Pages** — `_headers` and `vercel.json` are pre-configured to serve `Access-Control-Allow-Origin: *` on:
- `agent-manifest.json`
- `civicbid_exchange.network.json`
- `links.json`
- `agent-mcp.json`
- `bridge/agent-manifest.json`
- `.well-known/*`

---

## License

MIT License — see [LICENSE](./LICENSE).
