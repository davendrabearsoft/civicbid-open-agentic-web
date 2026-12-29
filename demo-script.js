// The scripted stand-in for the AI model in the no-key demo.
// It only decides which tool an agent calls next and how the answer is worded. The agents, their
// instructions, the tools, the hand-off and the confirmation come from the published network and
// the page itself, and every number in an answer is read from the tool result the page returned.

const usd = (amount) => `$${Number(amount).toLocaleString("en-US")}`;

export const DEMO_TURNS = [
  "I have $8,000 left this year. Which sprint packages fit, and are they under the federal micro-purchase limit?",
  "Add the Section 508 sprint to my bundle, and check the bundle against the purchase limits.",
  "Prepare a scope request for Example Parish Library, contact Jane Doe, email jane.doe@example.gov.",
];

const call = (name, args) => ({ name, args });

/** What the page did with a tool call, whether it answered in JSON or with an error message. */
export function readResult(content) {
  try {
    const data = JSON.parse(content);
    if (data && typeof data === "object") return { status: data.status || "succeeded", value: data.result ?? data };
  } catch {
    // A plain message, handled below.
  }
  return { status: "refused", value: { ok: false, reason: String(content).replace(/^Error from tool[^:]*:\s*/i, "") } };
}

function limitsLine(check) {
  const T = check.thresholdsUsd;
  const bundle = check.currentBundleAssessment;
  const federal = `${bundle.microPurchaseEligible ? "under" : "over"} the ${usd(T.FEDERAL_MICRO_PURCHASE_USD)} federal micro-purchase limit`;
  const louisiana = bundle.louisianaNoQuotesEligible
    ? `a Louisiana state agency needs no competing quotes up to ${usd(T.LA_NO_QUOTES_USD)}`
    : `it is over the ${usd(T.LA_NO_QUOTES_USD)} up to which a Louisiana state agency needs no competing quotes`;
  return `The bundle totals ${usd(bundle.totalUsd)}. That is ${federal}, and ${louisiana}. The buying agency decides which method applies.`;
}

/** The compliance_reviewer agent. It sees only the request handed to it. */
function reviewer(request, results) {
  if (!/scope request/i.test(request)) {
    if (!results.length) return call("website_evaluate_procurement_fit", {});
    return results[0].value.ok === false ? results[0].value.reason : limitsLine(results[0].value);
  }
  if (!results.length) return call("website_get_catalog_state", {});
  if (results.length === 1) {
    return call("website_submit_scope_request", {
      agencyOrOrg: "Example Parish Library",
      contactName: "Jane Doe",
      contactEmail: "jane.doe@example.gov",
      expectedVersion: results[0].value.version,
    });
  }
  const { status, value } = results[1];
  if (status === "cancelled") return "You chose not to go ahead, so no request was made and the bundle is unchanged.";
  if (status !== "succeeded" || value?.ok === false) return `No request was made. ${value?.reason || "The page did not confirm it."}`;
  return `Request ${value.referenceId} is ready for ${usd(value.totalUsd)}. It is non-binding, and nothing has been sent to BearSoft.`;
}

/** The civicbid_assistant agent, which talks to the visitor. */
function assistant(turn, results) {
  if (turn === 0) {
    if (!results.length) return call("website_evaluate_procurement_fit", { maxBudgetUsd: 8000 });
    const { value } = results[0];
    if (value.ok === false) return value.reason;
    const limit = usd(value.thresholdsUsd.FEDERAL_MICRO_PURCHASE_USD);
    const all = value.matchingPackages.every((p) => p.microPurchaseEligible);
    return [
      `${value.matchingCount} packages fit:`,
      ...value.matchingPackages.map((p) => `• ${p.name}: ${usd(p.priceUsd)}, ${p.hours} hours`),
      `${all ? "Each one is" : "Not all of them are"} under the ${limit} federal micro-purchase limit.`,
    ].join("\n");
  }
  if (turn === 1) {
    if (!results.length) return call("website_add_scope_package", { packageId: "wcag-508-remediation", sprints: 1 });
    if (results[0].value.ok === false) return `I could not add it. ${results[0].value.reason}`;
    if (results.length === 1) {
      return call("compliance_reviewer", { request: "Check the visitor's current bundle against the federal and Louisiana purchase limits." });
    }
    return `I added ${results[0].value.added.name}. ${results[1].text}`;
  }
  if (!results.length) {
    return call("compliance_reviewer", {
      request: "Prepare a scope request from the current bundle. Organization: Example Parish Library. Contact: Jane Doe. Email: jane.doe@example.gov.",
    });
  }
  return results[0].text;
}

/** Stands in for the runtime's LlmClient: the same chat() call, answered from the script above. */
export class ScriptedModel {
  constructor({ pause = () => Promise.resolve() } = {}) {
    this.baseUrl = "script://demo";
    this.mock = true;
    this.publisherFunded = false;
    this.turn = 0;
    this.pause = pause;
    this.calls = 0;
  }

  async chat({ messages, tools, signal }) {
    await this.pause();
    signal?.throwIfAborted?.();
    const start = messages.findLastIndex((m) => m.role === "user");
    const results = messages
      .slice(start)
      .filter((m) => m.role === "tool")
      .map((m) => readResult(m.content))
      // An agent's reply arrives as {text, source, …}; a tool's as {result, …}.
      .map(({ status, value }) => ({ status, value, text: value.text ?? value.reason ?? "" }));
    const offered = (tools || []).map((tool) => tool.function.name);
    // Only the front agent can hand work to the reviewer.
    const next = offered.includes("compliance_reviewer") ? assistant(this.turn, results) : reviewer(messages[start].content, results);
    this.calls += 1;
    if (typeof next === "string") return { content: next, toolCalls: [], finishReason: "stop", usage: null, model: "scripted-demo" };
    if (!offered.includes(next.name)) throw new Error(`The published network does not give this agent ${next.name}.`);
    return {
      content: "",
      toolCalls: [{ id: `demo-${this.calls}`, type: "function", function: { name: next.name, arguments: JSON.stringify(next.args) } }],
      finishReason: "tool_calls",
      usage: null,
      model: "scripted-demo",
    };
  }
}
