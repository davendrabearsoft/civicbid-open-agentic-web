// The guided demo: the published agent network at work, with no AI key.
// It runs a second copy of the runtime's engine. Only the AI model is replaced, by the script in
// demo-script.js. The agents, tools, purchase limits and confirmation dialog are the real ones.
import { CivicBidApp } from "./script.js";
import { DEMO_TURNS, ScriptedModel } from "./demo-script.js";

const STEP_MS = 900; // Long enough to follow each step.
const REVIEWER = "compliance_reviewer";
const STEPS = {
  website_get_catalog_state: "Reads the catalog and the bundle on this page",
  website_evaluate_procurement_fit: "Checks prices against the purchase limits",
  website_add_scope_package: "Adds a package to the bundle on this page",
  website_submit_scope_request: "Prepares the request, once you confirm it",
  [REVIEWER]: "Hands the work to the compliance reviewer",
};
const NEXT_LABELS = ["Start the demo", "Next: add a package", "Next: prepare a request"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (selector) => document.querySelector(selector);

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export class GuidedDemo {
  static turn = 0;
  static busy = false;
  static engine = null;
  static agents = new Map(); // trace id -> agent name
  static steps = new Map(); // trace id -> the step's line on the page
  static trail = null;

  static init() {
    $("#demo-next").addEventListener("click", () => GuidedDemo.next());
    for (const button of document.querySelectorAll("[data-demo-end]")) button.addEventListener("click", () => GuidedDemo.end());
    GuidedDemo.showControls();
  }

  static showControls() {
    const { turn, busy } = GuidedDemo;
    const next = $("#demo-next");
    if (busy) next.textContent = "Working…";
    else if (turn < DEMO_TURNS.length) next.textContent = NEXT_LABELS[turn];
    else next.textContent = GuidedDemo.declined ? "Ask again" : "Run it again";
    // Not "disabled": that would drop the keyboard focus.
    next.setAttribute("aria-disabled", String(busy));
    for (const button of document.querySelectorAll("[data-demo-end]")) button.setAttribute("aria-disabled", String(busy));
    $("#demo-end").hidden = !CivicBidApp.page.demo;
  }

  static async connect() {
    const [{ Engine }, { AssistantMount }] = await Promise.all([import("./runtime/index.js"), import("./site.js")]);
    const siteBase = new URL("./", import.meta.url).href;
    const engine = new Engine({
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    await engine.loadTop();
    engine.top.llm = new ScriptedModel({ pause: () => sleep(STEP_MS) });
    engine.onActionConfirm = async (items) => {
      const step = [...GuidedDemo.steps.values()].at(-1);
      GuidedDemo.mark(step, "waiting", "Waiting for you");
      try {
        const confirmed = await AssistantMount.review(items);
        GuidedDemo.declined = !confirmed;
        GuidedDemo.mark(step, confirmed ? "ok" : "no", confirmed ? "You confirmed" : "You said no");
        return confirmed;
      } catch (error) {
        GuidedDemo.mark(step, "no", "Refused");
        throw error;
      }
    };
    engine.trace.addEventListener("event", ({ detail }) => GuidedDemo.follow(detail));
    return engine;
  }

  static async next() {
    if (GuidedDemo.busy) return;
    if (GuidedDemo.turn >= DEMO_TURNS.length) {
      if (GuidedDemo.declined) GuidedDemo.turn = DEMO_TURNS.length - 1;
      else GuidedDemo.end();
    }
    GuidedDemo.busy = true;
    if (!CivicBidApp.page.demo) {
      CivicBidApp.page.beginDemo();
      $("#demo-body").hidden = false;
    }
    GuidedDemo.showControls();
    const log = $("#demo-log");
    const { turn } = GuidedDemo;
    const said = make("p", "demo-said", DEMO_TURNS[turn]);
    said.prepend(make("strong", "", "You ask: "));
    GuidedDemo.trail = make("ol", "demo-trail");
    GuidedDemo.trail.setAttribute("aria-label", "What the agents did");
    log.append(said, GuidedDemo.trail);
    GuidedDemo.keepInView();
    GuidedDemo.declined = false;
    try {
      GuidedDemo.engine ||= await GuidedDemo.connect();
      GuidedDemo.engine.top.llm.turn = turn;
      const { text } = await GuidedDemo.engine.runTurn(DEMO_TURNS[turn]);
      const answer = make("p", "demo-answer", text);
      answer.prepend(make("strong", "", "CivicBid assistant: "));
      log.append(answer);
      GuidedDemo.turn += 1;
    } catch (error) {
      console.error("The demo stopped", error);
      log.append(make("p", "demo-answer", "The demo could not finish this step. Check your connection and try it again."));
    } finally {
      GuidedDemo.busy = false;
      GuidedDemo.showActive("");
      GuidedDemo.showControls();
      GuidedDemo.keepInView();
    }
  }

  static end() {
    if (GuidedDemo.busy || !CivicBidApp.page.demo) return;
    GuidedDemo.turn = 0;
    GuidedDemo.declined = false;
    GuidedDemo.agents.clear();
    GuidedDemo.steps.clear();
    GuidedDemo.engine?.resetHistory?.();
    $("#demo-log").replaceChildren();
    $("#demo-body").hidden = true;
    CivicBidApp.page.endDemo();
    GuidedDemo.showControls();
    $("#demo-next").focus();
  }

  /** Turns the runtime's own trace into lines a visitor can read. */
  static follow(event) {
    if (event.kind === "agent" && event.phase === "start") {
      GuidedDemo.agents.set(event.id, event.agent);
      GuidedDemo.showActive(event.agent);
    } else if (event.kind === "agent" && event.phase === "end" && event.agent === REVIEWER) {
      GuidedDemo.showActive("civicbid_assistant");
    } else if (event.kind === "tool" && event.phase === "start" && STEPS[event.tool]) {
      const step = make("li", GuidedDemo.agents.get(event.parent) === REVIEWER ? "by-reviewer" : "");
      step.append(
        make("span", "demo-step-text", STEPS[event.tool]),
        make("code", "", event.tool.replace(/^website_/, "")),
        make("span", "demo-step-state", "Running"),
      );
      GuidedDemo.steps.set(event.id, step);
      GuidedDemo.trail.append(step);
      GuidedDemo.keepInView();
    } else if (event.kind === "tool" && event.phase === "end") {
      const step = GuidedDemo.steps.get(event.id);
      if (step && !step.dataset.state) GuidedDemo.mark(step, event.status === "ok" ? "ok" : "no", event.status === "ok" ? "Done" : "Refused");
    }
  }

  static mark(step, state, label) {
    if (!step) return;
    step.dataset.state = state;
    step.querySelector(".demo-step-state").textContent = label;
  }

  static showActive(agent) {
    for (const card of document.querySelectorAll("[data-demo-agent]")) card.classList.toggle("active", card.dataset.demoAgent === agent);
  }

  static keepInView() {
    const log = $("#demo-log");
    log.scrollTop = log.scrollHeight;
  }
}

if (typeof document !== "undefined" && $("#demo-next")) GuidedDemo.init();
