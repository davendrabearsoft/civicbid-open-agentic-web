# CivicBid Exchange - Open Agentic Public-Sector Capability & SOW Hub

> **Built for the Open Agentic Web Challenge (Cognizant AI Lab, MIT Project NANDA, Mozilla, AWS)** by **BearSoft LLC**

**CivicBid Exchange** is an Open Agentic Web (MVP Profile 0.3) static web application that turns a small software vendor's capability statement into something a government buyer, or the buyer's own AI agent, can question. It holds BearSoft's fixed-price sprints, NAICS codes and SAM.gov and Louisiana certification details, checks any bundle against current federal and Louisiana purchase limits, and prepares a Statement of Work request. The page works by hand with no AI key; the assistant uses the visitor's own.

### Try it in a minute, with no AI key

Open the [live site](https://davendrabearsoft.github.io/civicbid-open-agentic-web/) and choose **Start the demo**. It asks three questions as a buyer with $8,000 left, shows every step the two agents take, and stops at the real confirmation for your answer.

What is real: the published agent network, both agents and what each is allowed to use, the site actions, the limit checks and the confirmation dialog, all run by the unmodified runtime. What is scripted: the AI model. [`demo-script.js`](./demo-script.js) stands in for it, choosing each step and wording the answers. The demo contacts no AI provider, keeps the visitor's own bundle safe, and its request cannot be emailed.

### Purchase limits it uses

| Limit | Amount | Source |
| --- | --- | --- |
| Federal micro-purchase | $15,000 | [FAR 2.101, October 1, 2025](https://www.acquisition.gov/threshold-changes) |
| Federal simplified acquisition | $350,000 | [FAR 2.101, October 1, 2025](https://www.acquisition.gov/threshold-changes) |
| Louisiana state small purchase, no quotes required | $30,000 | [Executive Order JML 25-104](https://gov.louisiana.gov/assets/ExecutiveOrders/2025/JML-Exective-Order-25-104.pdf) |
| Louisiana state small purchase, three quotes | $60,000 | [Executive Order JML 25-104](https://gov.louisiana.gov/assets/ExecutiveOrders/2025/JML-Exective-Order-25-104.pdf) |

They are a guide: the buying agency decides which method applies, and the Louisiana limits do not cover professional or consulting service contracts.

---

## Live Deployment

- **Live Open Agentic Website:** https://davendrabearsoft.github.io/civicbid-open-agentic-web/
- **Live Community Tool (OAW Inspector & Bridge Runner):** https://davendrabearsoft.github.io/civicbid-open-agentic-web/inspector.html

---

## Key Open Agentic Web Capabilities

- **100% Client-Side Browser Execution (Zero Server Inference Cost):** Runs directly inside the visitor's browser using the Open Agentic Web reference runtime (`./runtime/`) with **Bring-Your-Own-Key (BYOK)** inference supporting **Mozilla Otari**, **OpenAI**, **Anthropic**, **Google Gemini**, **OpenRouter**, **Groq**, and custom OpenAI-compatible routers.
- **2-Agent Declarative Neuro SAN Network (`civicbid_exchange.hocon` -> `civicbid_exchange.network.json`):**
  1. `civicbid_assistant` (*Front Agent*): Grounded procurement advisor with CRUSE rich component rendering (`table`, `choice`, `form`, `chart`, `info`), orchestrating live catalog reads, deterministic threshold evaluations, and SOW bundle updates.
  2. `compliance_reviewer` (*Specialist Agent*): Checks a bundle against federal and Louisiana purchase limits, and is the **only** agent permitted to invoke the irreversible `website_submit_scope_request` action.
- **Shared Page & Agent State (`site-actions.js`):** Both the storefront page (built to WCAG 2.2 AA and scanned with axe) and the browser agents operate on the exact same `CivicBidApp.page` state (rendered 100% with safe DOM construction, zero `innerHTML`):
  - `get_catalog_state` (`read`) - BearSoft's published vendor details (`UEI JTRCK2RAKGM8`, `CAGE 28XQ6`, `LA Hudson #32724`), 6 fixed-price sprints, bundle totals, and version.
  - `evaluate_procurement_fit` (`read`) - filters packages by budget, NAICS code, Section 508 requirement, small-business program, or package IDs, and says which purchase limits each total falls under. Plain code decides this, not the model.
  - `add_scope_package` (`write`, reversible) - adds sprints to the visible SOW bundle.
  - `update_scope_quantities` (`write`, reversible) - updates or removes sprint counts.
  - `submit_scope_request` (`irreversible`, human-confirmed) - validates `expectedVersion` (and optional `expectedTotalUsd`), opens an accessible `<dialog>` showing the exact packages, total, and non-binding terms before executing. It then issues a reference number and a link that emails the request to BearSoft. The page itself sends nothing.
- **Cross-Origin Public Read Bridge (`bridge/bridge-actions.js`):** Shares both `get_catalog_state` and `evaluate_procurement_fit` with `callerOrigins: ["*"]`. GitHub Pages sends the needed CORS header itself; `_headers` and `vercel.json` do the same on Netlify, Cloudflare Pages and Vercel. This lets **any external Open Agentic Website or visiting procurement agent** query CivicBid Exchange programmatically without exposing visitor session state.

---

## Community Building Block: Open Agentic Web Inspector & Bridge Client

Built and shared under the MIT License for other Open Agentic Web developers:
- **`tools/oaw-inspector.mjs`** - Zero-dependency ES module (browser + Node.js 22+ CLI) that discovers any MVP 0.3 Open Agentic Website (`agent-manifest.json`, `links.json`, `.well-known/*`, `agent-mcp.json`, network agent boundaries, and action bridge) using `credentials: "omit"` (Spec §3.4), runs quick checks of the published files, and invokes public read actions over `nsdeploy-actions-v1`.
  ```bash
  node tools/oaw-inspector.mjs https://davendrabearsoft.github.io/civicbid-open-agentic-web/
  ```
- **`inspector.html` + `inspector.js`** - Live interactive browser utility (supports `?site=<url>` deep links) with visual conformance cards, agent topology visualization, Markdown audit export, and an interactive cross-origin action bridge runner.

---

## Testing

```bash
# Unit tests
npm test

# Both pages in Chrome, with a scripted stand-in for the AI model
npm run test:browser

# After editing civicbid_exchange.hocon, write civicbid_exchange.network.json again
npm run build:network

# Quick checks of the live site's published files
node tools/oaw-inspector.mjs https://davendrabearsoft.github.io/civicbid-open-agentic-web/
```

The official Stage 1 check lives in the challenge's repository. From a copy of [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web):

```bash
node conformance/check_site.mjs https://davendrabearsoft.github.io/civicbid-open-agentic-web/
```

---

## License

MIT License - see [LICENSE](./LICENSE).
