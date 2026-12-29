// Public cross-origin read bridge for CivicBid Exchange.
// Allows any peer Open Agentic Website to query public capabilities, NAICS codes,
// certifications, fixed-price sprint catalog, and deterministic procurement threshold fit
// without exposing visitor session data.
import { CivicBidApp } from "../script.js";

class BridgeActions {
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readCatalogAction());
    actions.register(BridgeActions.evaluateFitAction());
  }

  static readCatalogAction() {
    return {
      name: "get_catalog_state",
      description:
        "Read BearSoft LLC's public-sector vendor profile (UEI, CAGE, NAICS codes, certifications, limitations) and fixed-price sprint packages. Public read-only data; changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        ...CivicBidApp.catalogData(),
        bundle: CivicBidApp.page.emptyBundleSummary(),
        version: 0,
        latestRequest: null,
        mode: "public-read-bridge",
      }),
    };
  }

  static evaluateFitAction() {
    return {
      name: "evaluate_procurement_fit",
      description:
        "Deterministically filter BearSoft LLC's fixed-price sprint packages and compare prices with purchase limits: federal micro-purchase (up to $15,000), Louisiana small purchase (up to $30,000 with no quotes, up to $60,000 with three) and federal simplified acquisition (up to $350,000). Returns each limit's source. Public read-only data; changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          maxBudgetUsd: {
            type: "number",
            minimum: 0,
            description: "Optional maximum price per sprint package in USD.",
          },
          naicsCode: {
            type: "string",
            enum: ["541511", "541512", "541519", "518210"],
            description: "Optional NAICS code filter.",
          },
          requireSection508: {
            type: "boolean",
            description: "Optional filter for Section 508 / WCAG 2.2 AA compliant packages.",
          },
          setAside: {
            type: "string",
            enum: ["Small Business", "SDB", "LA Hudson (SE)", "LA SEBD"],
            description: "Optional small-business program the package must be offered under.",
          },
          packageIds: {
            type: "array",
            maxItems: 6,
            description: "Optional list of specific package IDs to evaluate together.",
            items: {
              type: "string",
              enum: CivicBidApp.page.catalogIds(),
            },
          },
        },
      },
      execute: (args) => CivicBidApp.page.evaluateProcurementFit(args || {}),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
