// Public cross-origin read bridge for CivicBid Exchange.
// Allows any peer Open Agentic Website to query public capabilities, NAICS codes,
// certifications, and fixed-price sprint catalog without exposing visitor session data.
import { CivicBidApp } from "../script.js";

class BridgeActions {
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readCatalogAction());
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
        bundle: { items: [], itemCount: 0, totalUsd: 0, totalHours: 0 },
        version: 0,
        latestRequest: null,
      }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
