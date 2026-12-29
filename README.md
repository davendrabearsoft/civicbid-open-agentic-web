# CivicBid Exchange - Open Agentic Public-Sector Capability & SOW Hub

> **Built for the Open Agentic Web Challenge (Cognizant AI Lab, MIT Project NANDA, Mozilla, AWS)** by **BearSoft LLC**

**CivicBid Exchange** is an Open Agentic Web (MVP Profile 0.3) static web application that turns public-sector software procurement capabilities, NAICS codes, SAM.gov/SDB/Louisiana Hudson certifications, acquisition threshold checks, and fixed-price sprint estimation into a **browser-executable, interoperable multi-agent network**.

---

## Live Deployment

- **Live Open Agentic Website:** https://davendrabearsoft.github.io/civicbid-open-agentic-web/
- **Live Community Tool (OAW Inspector & Bridge Runner):** https://davendrabearsoft.github.io/civicbid-open-agentic-web/inspector.html

---

## Key Open Agentic Web Capabilities

- **100% Client-Side Browser Execution (Zero Server Inference Cost):** Runs directly inside the visitor's browser using the Open Agentic Web reference runtime (`./runtime/`) with **Bring-Your-Own-Key (BYOK)** inference supporting **Mozilla Otari**, **OpenAI**, **Anthropic**, **Google Gemini**, **OpenRouter**, **Groq**, and custom OpenAI-compatible routers.
- **2-Agent Declarative Neuro SAN Network (`civicbid_exchange.hocon` -> `civicbid_exchange.network.json`):**
  1. `civicbid_assistant` (*Front Agent*): Grounded procurement advisor with CRUSE rich component rendering (`table`, `choice`, `form`, `chart`, `info`), orchestrating live catalog reads, deterministic threshold evaluations, and SOW bundle updates.
  2. `compliance_reviewer` (*Specialist Agent*): Isolates federal/state set-aside threshold verification (`$10K` Federal Micro-Purchase, `$25K` LA Hudson Small Purchase, `$250K` Federal Simplified Acquisition) and is the **only** agent permitted to invoke the irreversible `website_submit_scope_request` action.
- **Shared Page & Agent State (`site-actions.js`):** Both the interactive WCAG 2.2 AA storefront UI and the browser agents operate on the exact same `CivicBidApp.page` state (rendered 100% with safe DOM construction, zero `innerHTML`):
  - `get_catalog_state` (`read`) - live vendor credentials (`UEI JTRCK2RAKGM8`, `CAGE 28XQ6`, `LA Hudson #32724`), 6 fixed-price sprints, bundle totals, and version.
  - `evaluate_procurement_fit` (`read`) - deterministic filtering and threshold classification by budget, NAICS code, Section 508 requirement, set-aside program, or package IDs.
  - `add_scope_package` (`write`, reversible) - adds sprints to the visible SOW bundle.
  - `update_scope_quantities` (`write`, reversible) - updates or removes sprint counts.
  - `submit_scope_request` (`irreversible`, human-confirmed) - validates `expectedVersion` (and optional `expectedTotalUsd`), opens an accessible `<dialog>` showing destination origin, exact packages, fixed total, and non-binding terms before executing.
- **Cross-Origin Public Read Bridge (`bridge/bridge-actions.js`):** Shares both `get_catalog_state` and `evaluate_procurement_fit` with `callerOrigins: ["*"]` and CORS headers (`_headers` / `vercel.json`), allowing **any external Open Agentic Website or visiting procurement agent** to query CivicBid Exchange programmatically without exposing visitor session state.

---

## Community Building Block: Open Agentic Web Inspector & Bridge Client

Built and shared under the MIT License for other Open Agentic Web developers:
- **`tools/oaw-inspector.mjs`** - Zero-dependency ES module (browser + Node.js 22+ CLI) that discovers any MVP 0.3 Open Agentic Website (`agent-manifest.json`, `links.json`, `.well-known/*`, `agent-mcp.json`, network agent boundaries, and action bridge) using `credentials: "omit"` (Spec §3.4), runs a pre-flight conformance checklist, and invokes public read actions over `nsdeploy-actions-v1`.
  ```bash
  node tools/oaw-inspector.mjs https://davendrabearsoft.github.io/civicbid-open-agentic-web/
  ```
- **`inspector.html` + `inspector.js`** - Live interactive browser utility (supports `?site=<url>` deep links) with visual conformance cards, agent topology visualization, Markdown audit export, and an interactive cross-origin action bridge runner.

---

## Local Testing & Official Stage 1 Conformance Check

```bash
# Run full unit & conformance test suite
npm test

# Run the CLI pre-flight audit against the live site
node tools/oaw-inspector.mjs https://davendrabearsoft.github.io/civicbid-open-agentic-web/
```

---

## License

MIT License - see [LICENSE](./LICENSE).
