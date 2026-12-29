// Mounts the Open Agentic Web browser runtime inside CivicBid Exchange.
import { CivicBidApp } from "./script.js";

export class AssistantMount {
  static GREETING =
    "I can look up BearSoft LLC's SAM.gov, NAICS and Hudson details, check prices against federal and Louisiana purchase limits, build your Statement of Work bundle, and prepare a non-binding scope request once you confirm it.";

  static DIALOGS = {
    submit_scope_request: {
      title: "Prepare this non-binding scope request?",
      sentence:
        "This gives the request below a reference number and clears your current SOW bundle, which cannot be undone. BearSoft gets it only when you email it, using the link that appears next. No payment or contract is created.",
      demoSentence:
        "This is the real confirmation step, with made-up details from the demo. Say yes and the demo request gets a reference number. Say no and nothing happens. Neither one sends anything.",
      confirm: "Prepare scope request",
      decline: "Keep editing bundle",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      AssistantMount.showStatus(status, booted.engine);
      // The runtime redraws its header when the visitor saves or removes a key.
      const header = document.querySelector('[data-ns-slot="header"]');
      if (header) {
        new MutationObserver(() => AssistantMount.showStatus(status, booted.engine)).observe(header, {
          childList: true,
          subtree: true,
        });
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The assistant could not load. You can still use the catalog and SOW form directly.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static showStatus(status, engine) {
    const text = AssistantMount.needsKey(engine)
      ? "The assistant needs your own AI provider key (Otari, OpenAI, Anthropic, Gemini or another). Add it in AI model settings below. Everything else on this page works without one."
      : "Assistant ready. Ask a question below.";
    if (status && status.textContent !== text) status.textContent = text;
  }

  static needsKey(engine) {
    return (
      !engine.mockLLM &&
      !engine.publisherFundedLLM &&
      (!engine.byokKey || engine.byokKey === "demo")
    );
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.restoreFocus(previousFocus);
    return confirmed;
  }

  static async consent(info) {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.restoreFocus(previousFocus);
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments, item.origin) || {};
    } catch (error) {
      console.error("Could not prepare dialog details", error);
    }
    const { demoSentence, ...dialog } = AssistantMount.DIALOGS[item.action];
    if (CivicBidApp.page.demo) dialog.sentence = demoSentence;
    return {
      ...dialog,
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args, origin = "") {
    if (action === "submit_scope_request") {
      const check = CivicBidApp.page.checkScopeRequest(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      const pkgLines = check.summary.items
        .map((it) => `${it.sprints}x ${it.name} ($${it.lineTotalUsd.toLocaleString()})`)
        .join("; ");
      const details = {};
      if (origin) details.Site = origin;
      details.Organization = check.agencyOrOrg;
      details.Contact = `${check.contactName} (${check.contactEmail})`;
      details["Purchase method"] = check.procurementVehicle;
      details.Packages = pkgLines;
      details["Total Estimate"] = `$${check.summary.totalUsd.toLocaleString()} (${check.summary.totalHours} hrs)`;
      details.Terms = "Non-binding (no payment or contract obligation)";
      return details;
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    dialog.setAttribute("aria-describedby", "assistant-review-desc");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.id = "assistant-review-desc";
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);

    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }

    const actions = document.createElement("div");
    actions.className = "assistant-review-actions";
    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "assistant-confirm";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.type = "button";
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    actions.append(confirmButton, declineButton);

    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, actions);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static restoreFocus(previousFocus) {
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus();
      return;
    }
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined" && document.querySelector("#agent-app")) {
  await AssistantMount.start();
}
