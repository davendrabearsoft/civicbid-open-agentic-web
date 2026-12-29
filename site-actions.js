// Registers CivicBid Exchange's page operations with the Open Agentic Web browser runtime.
import { CivicBidApp } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.evaluateFitAction());
    actions.register(SiteActions.addPackageAction());
    actions.register(SiteActions.updateQuantitiesAction());
    actions.register(SiteActions.submitScopeAction());
  }

  static readStateAction() {
    return {
      name: "get_catalog_state",
      description:
        "Read BearSoft LLC's published public-sector vendor profile (UEI, CAGE, NAICS codes, certifications, limitations), all fixed-price sprint packages (ids, prices, hours, Section 508 tags, deliverables), the visitor's current SOW scope bundle, its version, the current purchase limits with their sources, and the latest prepared scope request. Call this before answering about services, pricing, certifications, or bundle totals, and again in every turn that needs the current version.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => CivicBidApp.page.getState(),
    };
  }

  static evaluateFitAction() {
    return {
      name: "evaluate_procurement_fit",
      description:
        "Deterministically filter sprint packages and compare prices with purchase limits (federal micro-purchase up to $15,000, Louisiana small purchase up to $30,000 with no quotes and up to $60,000 with three, federal simplified acquisition up to $350,000) by budget, NAICS code, Section 508 requirement, small-business program, or specific package IDs. Returns each limit's source. Read-only; changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          maxBudgetUsd: {
            type: "number",
            minimum: 0,
            description: "Optional maximum price per sprint package in USD (e.g. 15000 for federal micro-purchase).",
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

  static addPackageAction() {
    return {
      name: "add_scope_package",
      description:
        "Call only when the visitor asks to add a sprint package to their SOW scope bundle, using an exact packageId from website_get_catalog_state. Keeps existing packages and returns the updated bundle and new version. Does not prepare a scope request.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["packageId", "sprints"],
        properties: {
          packageId: {
            type: "string",
            enum: CivicBidApp.page.catalogIds(),
            description: "Exact package ID from website_get_catalog_state.",
          },
          sprints: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Number of sprints to add (1 to 10).",
          },
        },
      },
      execute: (args) => CivicBidApp.page.addPackage(args.packageId, args.sprints),
    };
  }

  static updateQuantitiesAction() {
    return {
      name: "update_scope_quantities",
      description:
        "Call only when the visitor asks to change or remove sprint quantities in their SOW scope bundle (use sprints: 0 to remove a package). Returns the updated bundle and new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: 10,
            description: "One or more unique package quantity updates to apply to the SOW bundle.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["packageId", "sprints"],
              properties: {
                packageId: {
                  type: "string",
                  enum: CivicBidApp.page.catalogIds(),
                  description: "Exact package ID to update.",
                },
                sprints: {
                  type: "integer",
                  minimum: 0,
                  maximum: 10,
                  description: "New sprint count for this package (0 removes it from the bundle).",
                },
              },
            },
          },
        },
      },
      execute: (args) => CivicBidApp.page.updateQuantities(args.items),
    };
  }

  static submitScopeAction() {
    return {
      name: "submit_scope_request",
      description:
        "Prepare a non-binding scope request from the visitor's current SOW scope bundle: it gets a reference number, the bundle is cleared, and the page shows a link for emailing it to BearSoft. The page itself sends nothing to BearSoft. First make sure the bundle is non-empty and you have the visitor's agency/organization name, contact name, and work email. Pass the exact expectedVersion read or returned in this turn. The browser opens a human confirmation dialog before running. Refuses a stale expectedVersion or mismatched expectedTotalUsd.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: [
          "agencyOrOrg",
          "contactName",
          "contactEmail",
          "expectedVersion",
        ],
        properties: {
          agencyOrOrg: {
            type: "string",
            maxLength: 120,
            description: "Agency or prime contractor organization name.",
          },
          contactName: {
            type: "string",
            maxLength: 80,
            description: "Full name of the requester.",
          },
          contactEmail: {
            type: "string",
            format: "email",
            maxLength: 120,
            description: "Work email address of the requester.",
          },
          procurementVehicle: {
            type: "string",
            maxLength: 100,
            description: "Optional purchase method or small-business program from the visitor. Omit this field if not specified; never pass null.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Latest bundle version read or returned in this turn.",
          },
          expectedTotalUsd: {
            type: "number",
            minimum: 1,
            description: "Optional latest bundle totalUsd confirmed with the visitor. Omit if unsure; never pass a formatted string.",
          },
        },
      },
      execute: (args) => CivicBidApp.page.submitScopeRequest(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
