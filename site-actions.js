// Registers CivicBid Exchange's page operations with the Open Agentic Web browser runtime.
import { CivicBidApp } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.addPackageAction());
    actions.register(SiteActions.updateQuantitiesAction());
    actions.register(SiteActions.submitScopeAction());
  }

  static readStateAction() {
    return {
      name: "get_catalog_state",
      description:
        "Read BearSoft LLC's verified public-sector vendor profile (UEI, CAGE, NAICS codes, certifications, limitations), all fixed-price sprint packages (ids, prices, hours, Section 508 tags, deliverables), the visitor's current SOW scope bundle, its version, and the latest submitted scope request. Call this before answering about services, pricing, certifications, or bundle totals, and again in every turn that needs the current version.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => CivicBidApp.page.getState(),
    };
  }

  static addPackageAction() {
    return {
      name: "add_scope_package",
      description:
        "Call only when the visitor asks to add a sprint package to their SOW scope bundle, using an exact packageId from website_get_catalog_state. Keeps existing packages and returns the updated bundle and new version. Does not submit a scope request.",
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
        "Set exact sprint counts for one or more packages in the visitor's SOW scope bundle (use sprints: 0 to remove a package). Returns the updated bundle and new version.",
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
            items: {
              type: "object",
              additionalProperties: false,
              required: ["packageId", "sprints"],
              properties: {
                packageId: {
                  type: "string",
                  enum: CivicBidApp.page.catalogIds(),
                },
                sprints: {
                  type: "integer",
                  minimum: 0,
                  maximum: 10,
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
        "Submit a non-binding RFP Scope Request for the visitor's current SOW scope bundle. First ask the visitor for their agency/organization name, contact name, and work email. In the same turn before calling this, call website_get_catalog_state to get the current version and totalUsd. The browser opens a human confirmation dialog before running. Refuses a stale expectedVersion or mismatched expectedTotalUsd.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: [
          "agencyOrOrg",
          "contactName",
          "contactEmail",
          "expectedVersion",
          "expectedTotalUsd",
        ],
        properties: {
          agencyOrOrg: {
            type: "string",
            minLength: 2,
            maxLength: 120,
            description: "Agency or prime contractor organization name.",
          },
          contactName: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Full name of the requester.",
          },
          contactEmail: {
            type: "string",
            minLength: 5,
            maxLength: 120,
            description: "Work email address of the requester.",
          },
          procurementVehicle: {
            type: "string",
            maxLength: 100,
            description: "Optional target set-aside or acquisition vehicle.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Latest bundle version read in this turn.",
          },
          expectedTotalUsd: {
            type: "number",
            minimum: 1,
            description: "Latest bundle totalUsd confirmed with the visitor.",
          },
        },
      },
      execute: (args) => CivicBidApp.page.submitScopeRequest(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
