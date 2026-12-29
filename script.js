// CivicBid Exchange - Core catalog, procurement fit evaluator, live SOW bundle state, and accessible DOM renderer.
// Both the manual HTML page and the Open Agentic Web site-actions.js share CivicBidApp.page.

// BearSoft's own statuses, so they are the same for every package.
const VENDOR_PROGRAMS = ['Small Business', 'SDB', 'LA Hudson (SE)', 'LA SEBD'];

const CAPABILITY_PACKAGES = [
  {
    id: 'm365-power-sprint',
    name: 'M365 & Power Platform Workflow Modernization Sprint',
    naics: '541511',
    priceUsd: 8500,
    hours: 60,
    durationWeeks: 2,
    section508: true,
    clearanceRequired: false,
    setAsideEligible: VENDOR_PROGRAMS,
    description:
      'Configuration-first SharePoint, Power Automate, and Power Apps workflow automation replacing brittle spreadsheets and manual approvals inside existing Microsoft 365 tenants.',
    deliverables: [
      'Automated Power Automate approval & audit trail flows',
      'WCAG 2.2 AA accessible intake portal',
      'Tenant handover runbook & admin training',
    ],
  },
  {
    id: 'legacy-api-bridge',
    name: 'Legacy Database & API Modernization Bridge',
    naics: '541512',
    priceUsd: 12000,
    hours: 80,
    durationWeeks: 3,
    section508: true,
    clearanceRequired: false,
    setAsideEligible: VENDOR_PROGRAMS,
    description:
      'Zero-downtime REST/GraphQL facade and PostgreSQL migration layer wrapping legacy ERP, inventory, or case-management systems with automated validation tests.',
    deliverables: [
      'OpenAPI 3.1 typed integration service + webhook retry queue',
      'Automated schema verification & reconciliation tests',
      'Containerized Docker deployment package',
    ],
  },
  {
    id: 'wcag-508-remediation',
    name: 'Section 508 & WCAG 2.2 AA Accessibility Remediation',
    naics: '541519',
    priceUsd: 6500,
    hours: 45,
    durationWeeks: 2,
    section508: true,
    clearanceRequired: false,
    setAsideEligible: VENDOR_PROGRAMS,
    description:
      'Full keyboard navigation, ARIA landmark audit, screen-reader remediation, color contrast fixes, and VPAT 2.5 accessibility conformance reporting for public-facing portals.',
    deliverables: [
      'Remediation PRs with automated axe/Playwright CI checks',
      'Screen-reader (NVDA/VoiceOver) verification report',
      'Draft VPAT 2.5 (WCAG 2.2 AA) compliance sheet',
    ],
  },
  {
    id: 'private-ai-rag-pilot',
    name: 'Private Document Intelligence & Compliant RAG Pilot',
    naics: '541511',
    priceUsd: 14500,
    hours: 95,
    durationWeeks: 3,
    section508: true,
    clearanceRequired: false,
    setAsideEligible: VENDOR_PROGRAMS,
    description:
      'Source-grounded private AI assistant deployed inside customer cloud boundaries (Vertex AI / Azure OpenAI / Bedrock) with citation verification and zero training on agency data.',
    deliverables: [
      'Citation-grounded document search & synthesis pipeline',
      'Role-based access controls & audit logging',
      'Evaluation benchmark suite on agency test documents',
    ],
  },
  {
    id: 'cloud-hosting-hardening',
    name: 'Cloud Infrastructure & Observability Hardening Sprint',
    naics: '518210',
    priceUsd: 7500,
    hours: 50,
    durationWeeks: 2,
    section508: true,
    clearanceRequired: false,
    setAsideEligible: VENDOR_PROGRAMS,
    description:
      'Production PostgreSQL backups, TLS/CSP security headers, zero-downtime CI/CD pipelines, and uptime telemetry for municipal and state web services.',
    deliverables: [
      'Infrastructure-as-Code templates & automated backups',
      'Security header & dependency vulnerability hardening',
      'Alerting dashboard & disaster-recovery runbook',
    ],
  },
  {
    id: 'rapid-discovery-prototype',
    name: 'Rapid 10-Day Interactive Prototype & Architecture Brief',
    naics: '541512',
    priceUsd: 5500,
    hours: 40,
    durationWeeks: 2,
    section508: true,
    clearanceRequired: false,
    setAsideEligible: VENDOR_PROGRAMS,
    description:
      'Clickable, browser-hosted working prototype plus technical architecture, risk register, and fixed-price roadmap ready for micro-purchase or SBIR/STTR Phase I evaluation.',
    deliverables: [
      'Hosted interactive functional web prototype',
      'System architecture & data-flow diagrams',
      'Fixed-price Phase II implementation roadmap',
    ],
  },
];

const VENDOR_PROFILE = {
  legalName: 'BearSoft LLC',
  location: '3510 Kent Dr, New Orleans, LA 70131',
  samStatus: 'Active (All Awards)',
  uei: 'JTRCK2RAKGM8',
  cage: '28XQ6',
  duns: '034981016',
  naicsPrimary: '541511',
  naicsCodes: ['541511', '541512', '541519', '518210'],
  certifications: [
    'U.S. Small Business',
    'Self-Certified Small Disadvantaged Business (SDB)',
    'Minority-Owned Business (Subcontinent Asian American)',
    'Nontraditional Defense Contractor (NTDC)',
    'Louisiana Hudson Initiative Small Entrepreneurship (SE #32724)',
    'Louisiana SEBD Certified (#32724)',
  ],
  laGovVendorId: '310343278',
  contactEmail: 'davendra@bearsoft.org',
  contactPhone: '(504) 358-8357',
  website: 'https://www.bearsoft.org/gov/',
  source: 'Published by BearSoft LLC. Confirm registration at https://sam.gov by searching the UEI or CAGE code.',
  capabilityStatementPdf: 'https://www.bearsoft.org/BearSoft-LLC-Capability-Statement.pdf',
  limitations: [
    'Cannot accept online credit card payments or bind a legal government contract on this page (scope requests are non-binding inquiries only).',
    'Does not hold a Top Secret / Facility Security Clearance (unclassified & CUI-ready workflows only).',
    'Cannot issue formal GSA Schedule quotes or custom negotiated hourly discounts automatically.',
  ],
};

const SAMPLE_QUERIES = [
  'I have $8,000 left this year. Which sprint packages fit, and are they under the federal micro-purchase limit? Show a price comparison chart.',
  "What are BearSoft LLC's SAM.gov UEI, CAGE code, NAICS codes, and Louisiana Hudson Initiative certification?",
  'Add one Legacy Database & API sprint and one Section 508 remediation sprint to my SOW bundle, and check which federal and Louisiana purchase limits apply.',
  'Add one Rapid 10-Day Interactive Prototype sprint to my SOW bundle and prepare a non-binding scope request for Example Parish Library, contact Jane Doe, email jane.doe@example.gov.',
  'Can you execute a Top Secret cleared contract or process my government purchase card online right now?',
];

// Federal limits: FAR 2.101, raised on October 1, 2025.
// Louisiana limits: Executive Order JML 25-104, signed September 16, 2025.
const THRESHOLDS = {
  FEDERAL_MICRO_PURCHASE_USD: 15000,
  LA_NO_QUOTES_USD: 30000,
  LA_SMALL_PURCHASE_USD: 60000,
  FEDERAL_SIMPLIFIED_ACQUISITION_USD: 350000,
};

const THRESHOLD_SOURCES = {
  federal: {
    rule: 'FAR 2.101, effective October 1, 2025',
    url: 'https://www.acquisition.gov/threshold-changes',
  },
  louisiana: {
    rule: 'Executive Order JML 25-104, signed September 16, 2025',
    url: 'https://gov.louisiana.gov/assets/ExecutiveOrders/2025/JML-Exective-Order-25-104.pdf',
  },
  notes: [
    'These limits are a guide. The buying agency decides which purchase method applies.',
    'The Louisiana limits are for state agencies buying supplies or operating services. They do not cover professional or consulting service contracts.',
    'From $30,000 to $60,000, a Louisiana agency may skip the three quotes when it buys from a certified small entrepreneurship, such as BearSoft, at a reasonable price.',
    'A purchase may not be split up to stay under a limit.',
  ],
};

const usd = (amount) => `$${amount.toLocaleString('en-US')}`;

function classifyTotal(total) {
  const T = THRESHOLDS;
  let recommendedVehicle = 'None selected';
  if (total > T.FEDERAL_SIMPLIFIED_ACQUISITION_USD) {
    recommendedVehicle = 'Formal competitive RFP, or a subcontract under a prime contractor';
  } else if (total > T.LA_SMALL_PURCHASE_USD) {
    recommendedVehicle = `Federal simplified acquisition (up to ${usd(T.FEDERAL_SIMPLIFIED_ACQUISITION_USD)})`;
  } else if (total > T.LA_NO_QUOTES_USD) {
    recommendedVehicle = `Louisiana small purchase with three quotes (up to ${usd(T.LA_SMALL_PURCHASE_USD)}), or federal simplified acquisition (up to ${usd(T.FEDERAL_SIMPLIFIED_ACQUISITION_USD)})`;
  } else if (total > T.FEDERAL_MICRO_PURCHASE_USD) {
    recommendedVehicle = `Louisiana small purchase with no quotes required (up to ${usd(T.LA_NO_QUOTES_USD)}), or federal simplified acquisition (up to ${usd(T.FEDERAL_SIMPLIFIED_ACQUISITION_USD)})`;
  } else if (total > 0) {
    recommendedVehicle = `Federal micro-purchase (up to ${usd(T.FEDERAL_MICRO_PURCHASE_USD)}), or Louisiana small purchase with no quotes required (up to ${usd(T.LA_NO_QUOTES_USD)})`;
  }
  return {
    microPurchaseEligible: total > 0 && total <= T.FEDERAL_MICRO_PURCHASE_USD,
    louisianaNoQuotesEligible: total > 0 && total <= T.LA_NO_QUOTES_USD,
    louisianaSmallPurchaseEligible: total > 0 && total <= T.LA_SMALL_PURCHASE_USD,
    simplifiedAcquisitionEligible: total > 0 && total <= T.FEDERAL_SIMPLIFIED_ACQUISITION_USD,
    recommendedVehicle,
  };
}

// Every visitor's page counts on its own, so a random part keeps reference numbers apart.
function newReferenceId() {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const picks = crypto.getRandomValues(new Uint8Array(6));
  return `SOW-${new Date().getUTCFullYear()}-${Array.from(picks, (n) => letters[n % letters.length]).join('')}`;
}

function hasControlChars(str) {
  return /[\u0000-\u001f\u007f]/.test(str);
}

function makeSep() {
  const sep = document.createElement('span');
  sep.setAttribute('aria-hidden', 'true');
  sep.textContent = ' · ';
  return sep;
}

class CivicBidPage {
  constructor() {
    this.bundle = new Map(); // packageId -> sprintCount (1..10)
    this.version = 0;
    this.latestRequest = null;
    this.demo = false; // true while the guided demo has the page
    this._saved = null;
    this._lastStatusAnnouncement = '';
  }

  /** Puts the visitor's own bundle and request aside, so the demo can't change them. */
  beginDemo() {
    if (this.demo) return;
    this._saved = { bundle: new Map(this.bundle), latestRequest: this.latestRequest };
    this.demo = true;
    this._swapState(new Map(), null);
  }

  /** Throws the demo's bundle and request away and brings the visitor's back. */
  endDemo() {
    if (!this.demo) return;
    const { bundle, latestRequest } = this._saved;
    this.demo = false;
    this._saved = null;
    this._swapState(bundle, latestRequest);
  }

  _swapState(bundle, latestRequest) {
    this.bundle = bundle;
    this.latestRequest = latestRequest;
    this.version += 1; // An agent that read the page before the change must read it again.
    if (typeof document !== 'undefined') {
      const fb = document.getElementById('form-feedback');
      if (fb) fb.textContent = '';
    }
    this.render();
  }

  reset() {
    this.demo = false;
    this._saved = null;
    this.bundle.clear();
    this.version = 0;
    this.latestRequest = null;
    this._lastStatusAnnouncement = '';
    this.render();
  }

  catalogIds() {
    return CAPABILITY_PACKAGES.map((p) => p.id);
  }

  getPackage(id) {
    return CAPABILITY_PACKAGES.find((p) => p.id === id) || null;
  }

  emptyBundleSummary() {
    return {
      items: [],
      itemCount: 0,
      totalUsd: 0,
      totalHours: 0,
      estimatedWeeks: 0,
      ...classifyTotal(0),
    };
  }

  computeBundleSummary() {
    const items = [];
    let totalUsd = 0;
    let totalHours = 0;
    let totalWeeks = 0;

    for (const [id, sprints] of this.bundle.entries()) {
      const pkg = this.getPackage(id);
      if (!pkg || sprints <= 0) continue;
      const lineUsd = pkg.priceUsd * sprints;
      const lineHours = pkg.hours * sprints;
      const lineWeeks = pkg.durationWeeks * sprints;
      totalUsd += lineUsd;
      totalHours += lineHours;
      totalWeeks += lineWeeks;
      items.push({
        id: pkg.id,
        name: pkg.name,
        naics: pkg.naics,
        sprints,
        unitPriceUsd: pkg.priceUsd,
        lineTotalUsd: lineUsd,
        lineHours,
        lineWeeks,
      });
    }

    return {
      items,
      itemCount: items.reduce((a, b) => a + b.sprints, 0),
      totalUsd,
      totalHours,
      estimatedWeeks: totalWeeks,
      ...classifyTotal(totalUsd),
    };
  }

  evaluateProcurementFit(criteria = {}) {
    const opts = criteria && typeof criteria === 'object' ? criteria : {};
    if (opts.maxBudgetUsd !== undefined && (typeof opts.maxBudgetUsd !== 'number' || !Number.isFinite(opts.maxBudgetUsd) || opts.maxBudgetUsd < 0)) {
      return { ok: false, field: 'maxBudgetUsd', reason: 'maxBudgetUsd must be a non-negative number.' };
    }
    if (opts.naicsCode !== undefined && !VENDOR_PROFILE.naicsCodes.includes(String(opts.naicsCode))) {
      return {
        ok: false,
        field: 'naicsCode',
        reason: `Unsupported NAICS code "${opts.naicsCode}". Supported codes: ${VENDOR_PROFILE.naicsCodes.join(', ')}.`,
      };
    }
    if (opts.setAside !== undefined && !VENDOR_PROGRAMS.includes(opts.setAside)) {
      return { ok: false, field: 'setAside', reason: `Unknown program "${opts.setAside}". Use one of: ${VENDOR_PROGRAMS.join(', ')}.` };
    }

    let pool = CAPABILITY_PACKAGES.slice();
    if (Array.isArray(opts.packageIds) && opts.packageIds.length > 0) {
      const seen = new Set();
      for (const id of opts.packageIds) {
        if (!this.getPackage(id)) {
          return { ok: false, field: 'packageIds', reason: `Unknown package id "${id}".` };
        }
        seen.add(id);
      }
      pool = pool.filter((p) => seen.has(p.id));
    }
    if (opts.naicsCode) {
      pool = pool.filter((p) => p.naics === String(opts.naicsCode));
    }
    if (opts.requireSection508 === true) {
      pool = pool.filter((p) => p.section508 === true);
    }
    if (opts.setAside) {
      pool = pool.filter((p) => p.setAsideEligible.includes(opts.setAside));
    }
    if (typeof opts.maxBudgetUsd === 'number') {
      pool = pool.filter((p) => p.priceUsd <= opts.maxBudgetUsd);
    }

    pool.sort((a, b) => a.priceUsd - b.priceUsd);

    const combinedUsd = pool.reduce((sum, p) => sum + p.priceUsd, 0);
    const combinedHours = pool.reduce((sum, p) => sum + p.hours, 0);
    const combinedWeeks = pool.reduce((sum, p) => sum + p.durationWeeks, 0);

    const currentBundle = this.computeBundleSummary();

    return {
      ok: true,
      criteria: {
        maxBudgetUsd: opts.maxBudgetUsd ?? null,
        naicsCode: opts.naicsCode ?? null,
        requireSection508: opts.requireSection508 ?? null,
        setAside: opts.setAside ?? null,
        packageIds: Array.isArray(opts.packageIds) ? opts.packageIds : null,
      },
      thresholdsUsd: structuredClone(THRESHOLDS),
      thresholdSources: structuredClone(THRESHOLD_SOURCES),
      matchingPackages: pool.map((p) => ({
        id: p.id,
        name: p.name,
        naics: p.naics,
        priceUsd: p.priceUsd,
        hours: p.hours,
        durationWeeks: p.durationWeeks,
        section508: p.section508,
        setAsideEligible: [...p.setAsideEligible],
        microPurchaseEligible: p.priceUsd <= THRESHOLDS.FEDERAL_MICRO_PURCHASE_USD,
      })),
      matchingCount: pool.length,
      combinedMatchingEstimate: {
        note: 'What it would cost to buy one of every matching package.',
        totalUsd: combinedUsd,
        ...classifyTotal(combinedUsd),
        totalHours: combinedHours,
        estimatedWeeks: combinedWeeks,
      },
      currentBundleAssessment: {
        itemCount: currentBundle.itemCount,
        totalHours: currentBundle.totalHours,
        estimatedWeeks: currentBundle.estimatedWeeks,
        totalUsd: currentBundle.totalUsd,
        ...classifyTotal(currentBundle.totalUsd),
      },
      vendorEligibility: {
        legalName: VENDOR_PROFILE.legalName,
        samStatus: VENDOR_PROFILE.samStatus,
        uei: VENDOR_PROFILE.uei,
        cage: VENDOR_PROFILE.cage,
        certifications: [...VENDOR_PROFILE.certifications],
        clearanceSupported: false,
      },
    };
  }

  getState() {
    // The assistant reads this, and what it reads goes to the visitor's AI provider. So the
    // name and email typed into the form stay out of it.
    const { contactName, contactEmail, ...latestRequest } = this.latestRequest || {};
    return structuredClone({
      vendor: VENDOR_PROFILE,
      catalog: CAPABILITY_PACKAGES,
      bundle: this.computeBundleSummary(),
      version: this.version,
      latestRequest: this.latestRequest ? latestRequest : null,
      thresholdsUsd: THRESHOLDS,
      thresholdSources: THRESHOLD_SOURCES,
    });
  }

  addPackage(packageId, sprints = 1) {
    const pkg = this.getPackage(packageId);
    if (!pkg) {
      return { ok: false, field: 'packageId', reason: `Unknown package id "${packageId}".` };
    }
    if (!Number.isInteger(sprints) || sprints < 1 || sprints > 10) {
      return { ok: false, field: 'sprints', reason: 'Sprints must be an integer between 1 and 10.' };
    }
    const nextQty = (this.bundle.get(packageId) || 0) + sprints;
    if (nextQty > 10) {
      return { ok: false, field: 'sprints', reason: `Maximum 10 sprints per package (${pkg.name} would reach ${nextQty}).` };
    }
    this.bundle.set(packageId, nextQty);
    this.version += 1;
    this._lastStatusAnnouncement = `Added ${sprints} sprint${sprints === 1 ? '' : 's'} of ${pkg.name}. Bundle total is $${this.computeBundleSummary().totalUsd.toLocaleString()}.`;
    this.render();
    return {
      ok: true,
      added: { packageId, name: pkg.name, sprintsAdded: sprints, totalSprints: nextQty },
      bundle: this.computeBundleSummary(),
      version: this.version,
    };
  }

  updateQuantities(updates) {
    if (!Array.isArray(updates) || updates.length === 0) {
      return { ok: false, field: 'items', reason: 'Provide at least one package quantity update.' };
    }
    const seenIds = new Set();
    for (const u of updates) {
      if (!u || typeof u !== 'object') {
        return { ok: false, field: 'items', reason: 'Each quantity update item must be an object with packageId and sprints.' };
      }
      if (!this.getPackage(u.packageId)) {
        return { ok: false, field: 'packageId', reason: `Unknown package id "${u.packageId}".` };
      }
      if (seenIds.has(u.packageId)) {
        return { ok: false, field: 'items', reason: `Duplicate package id "${u.packageId}" in quantity updates.` };
      }
      seenIds.add(u.packageId);
      if (!Number.isInteger(u.sprints) || u.sprints < 0 || u.sprints > 10) {
        return { ok: false, field: 'sprints', reason: `Sprints for ${u.packageId} must be an integer from 0 to 10.` };
      }
    }
    for (const u of updates) {
      if (u.sprints === 0) this.bundle.delete(u.packageId);
      else this.bundle.set(u.packageId, u.sprints);
    }
    this.version += 1;
    const summary = this.computeBundleSummary();
    this._lastStatusAnnouncement =
      summary.itemCount === 0
        ? 'SOW scope bundle cleared.'
        : `Updated SOW bundle to ${summary.itemCount} sprint${summary.itemCount === 1 ? '' : 's'} ($${summary.totalUsd.toLocaleString()}).`;
    this.render();
    return {
      ok: true,
      bundle: summary,
      version: this.version,
    };
  }

  clearBundle() {
    if (this.bundle.size === 0) return { ok: true, bundle: this.computeBundleSummary(), version: this.version };
    this.bundle.clear();
    this.version += 1;
    this._lastStatusAnnouncement = 'Cleared all packages from the SOW scope bundle.';
    this.render();
    return { ok: true, bundle: this.computeBundleSummary(), version: this.version };
  }

  checkScopeRequest(args) {
    const summary = this.computeBundleSummary();
    if (summary.items.length === 0) {
      return { ok: false, field: 'bundle', reason: 'The SOW scope bundle is empty. Add at least one capability package first.' };
    }
    const org = String(args?.agencyOrOrg ?? '').trim();
    const name = String(args?.contactName ?? '').trim();
    const email = String(args?.contactEmail ?? '').trim();
    const rawVehicle = String(args?.procurementVehicle ?? '').trim();

    if (org.length < 2 || org.length > 120 || hasControlChars(org)) {
      return { ok: false, field: 'agencyOrOrg', reason: 'Agency or organization name must be 2 to 120 characters.' };
    }
    if (name.length < 2 || name.length > 80 || hasControlChars(name)) {
      return { ok: false, field: 'contactName', reason: 'Contact name must be 2 to 80 characters.' };
    }
    if (email.length < 5 || email.length > 120 || hasControlChars(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, field: 'contactEmail', reason: 'A valid work email address is required.' };
    }
    if (rawVehicle.length > 100 || hasControlChars(rawVehicle)) {
      return { ok: false, field: 'procurementVehicle', reason: 'Procurement vehicle must be 100 characters or fewer.' };
    }
    if (!Number.isInteger(args?.expectedVersion) || args.expectedVersion !== this.version) {
      return {
        ok: false,
        field: 'expectedVersion',
        reason: `Bundle changed since you last read it (expected version ${args?.expectedVersion}, current version ${this.version}). Read the latest catalog state again.`,
      };
    }
    if (args?.expectedTotalUsd !== undefined) {
      if (typeof args.expectedTotalUsd !== 'number' || !Number.isFinite(args.expectedTotalUsd) || args.expectedTotalUsd !== summary.totalUsd) {
        return {
          ok: false,
          field: 'expectedTotalUsd',
          reason: `Bundle total changed (expected $${args.expectedTotalUsd}, actual $${summary.totalUsd}). Confirm the updated total first.`,
        };
      }
    }

    return {
      ok: true,
      summary,
      agencyOrOrg: org,
      contactName: name,
      contactEmail: email,
      procurementVehicle: rawVehicle || 'Not decided yet',
    };
  }

  submitScopeRequest(args) {
    const check = this.checkScopeRequest(args);
    if (!check.ok) return check;

    const refId = newReferenceId();
    const receipt = {
      ok: true,
      referenceId: refId,
      status: 'PREPARED_NOT_SENT',
      sentToVendor: false,
      nextStep: this.demo
        ? 'This is a demo request with made-up details. Nothing was sent, and it cannot be sent.'
        : 'This page has not sent anything to BearSoft. To send the request, use the "Email this request to BearSoft" link next to the receipt.',
      bindingContract: false,
      preparedAt: new Date().toISOString(),
      agencyOrOrg: check.agencyOrOrg,
      contactName: check.contactName,
      contactEmail: check.contactEmail,
      procurementVehicle: check.procurementVehicle,
      items: check.summary.items,
      totalUsd: check.summary.totalUsd,
      totalHours: check.summary.totalHours,
      estimatedWeeks: check.summary.estimatedWeeks,
      vendorUei: VENDOR_PROFILE.uei,
      vendorCage: VENDOR_PROFILE.cage,
    };

    this.latestRequest = receipt;
    this.bundle.clear();
    this.version += 1;
    this._lastStatusAnnouncement = this.demo
      ? `Prepared demo request ${refId}. It cannot be sent.`
      : `Prepared scope request ${refId} for $${receipt.totalUsd.toLocaleString()}. Email it to BearSoft to send it.`;

    // Clear stale validation feedback without stealing focus from chat/dialog.
    if (typeof document !== 'undefined' && !this.demo) {
      const fb = document.getElementById('form-feedback');
      if (fb) {
        fb.className = 'form-feedback ok';
        fb.setAttribute('role', 'status');
        fb.textContent = `Scope request ${refId} is ready. Email it below to send it.`;
      }
    }

    this.render();
    return structuredClone(receipt);
  }

  formatSowMarkdown() {
    const summary = this.computeBundleSummary();
    const lines = [
      `# Statement of Work Estimate - ${VENDOR_PROFILE.legalName}`,
      '',
      `- **SAM.gov:** ${VENDOR_PROFILE.samStatus} | **UEI:** \`${VENDOR_PROFILE.uei}\` | **CAGE:** \`${VENDOR_PROFILE.cage}\``,
      `- **Certifications:** ${VENDOR_PROFILE.certifications.join('; ')}`,
      `- **Contact:** ${VENDOR_PROFILE.contactEmail} | ${VENDOR_PROFILE.contactPhone}`,
      '',
    ];
    if (!summary.items.length) {
      lines.push('_No sprint packages currently selected._');
    } else {
      lines.push('| Package | NAICS | Sprints | Hours | Fixed Estimate |');
      lines.push('| --- | --- | ---: | ---: | ---: |');
      for (const it of summary.items) {
        lines.push(`| ${it.name} | ${it.naics} | ${it.sprints} | ${it.lineHours} | $${it.lineTotalUsd.toLocaleString()} |`);
      }
      lines.push('');
      lines.push(`- **Total Hours:** ${summary.totalHours} hrs (~${summary.estimatedWeeks} sprint-weeks)`);
      lines.push(`- **Total Fixed Estimate:** $${summary.totalUsd.toLocaleString()} (Non-binding ROM estimate)`);
      lines.push(`- **Possible purchase path:** ${summary.recommendedVehicle}. The buying agency decides.`);
    }
    return lines.join('\n');
  }

  // A ready-to-send email in the visitor's own mail program. Nothing is sent from this page.
  requestMailto() {
    const q = this.latestRequest;
    if (!q || this.demo) return '';
    const body = [
      `Scope request ${q.referenceId}`,
      '',
      `Organization: ${q.agencyOrOrg}`,
      `Contact: ${q.contactName} (${q.contactEmail})`,
      `Purchase method: ${q.procurementVehicle}`,
      '',
      ...q.items.map((it) => `${it.sprints} x ${it.name}: ${usd(it.lineTotalUsd)}`),
      `Total estimate: ${usd(q.totalUsd)} (${q.totalHours} hours)`,
      '',
      'This is a non-binding request, not a contract.',
    ].join('\r\n');
    return `mailto:${VENDOR_PROFILE.contactEmail}?subject=${encodeURIComponent(`Scope request ${q.referenceId}`)}&body=${encodeURIComponent(body)}`;
  }

  render(focusRestore = null) {
    if (typeof document === 'undefined') return;
    const grid = document.getElementById('catalog-grid');
    if (grid && !grid.dataset.rendered) {
      grid.dataset.rendered = 'true';
      const cards = CAPABILITY_PACKAGES.map((pkg) => {
        const card = document.createElement('article');
        card.className = 'pkg-card';
        card.dataset.pkgId = pkg.id;

        const body = document.createElement('div');
        const top = document.createElement('div');
        top.className = 'pkg-top';
        const h3 = document.createElement('h3');
        h3.textContent = pkg.name;
        const price = document.createElement('span');
        price.className = 'price-pill';
        price.textContent = `$${pkg.priceUsd.toLocaleString()}`;
        top.append(h3, price);

        const meta = document.createElement('div');
        meta.className = 'pkg-meta';
        const t1 = document.createElement('span');
        t1.className = 'meta-tag';
        t1.textContent = `NAICS ${pkg.naics}`;
        const t2 = document.createElement('span');
        t2.className = 'meta-tag';
        t2.textContent = `${pkg.hours} hrs, ${pkg.durationWeeks} wks`;
        const t3 = document.createElement('span');
        t3.className = 'meta-tag';
        t3.textContent = 'WCAG 2.2 AA / 508';
        meta.append(t1, t2, t3);

        const desc = document.createElement('p');
        desc.className = 'pkg-desc';
        desc.textContent = pkg.description;

        const ul = document.createElement('ul');
        ul.className = 'pkg-deliverables';
        for (const d of pkg.deliverables) {
          const li = document.createElement('li');
          li.textContent = d;
          ul.append(li);
        }
        body.append(top, meta, desc, ul);

        const actions = document.createElement('div');
        actions.className = 'pkg-actions';
        const idLabel = document.createElement('span');
        idLabel.className = 'muted small';
        idLabel.append('ID: ');
        const idCode = document.createElement('code');
        idCode.textContent = pkg.id;
        idLabel.append(idCode);

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-add';
        addBtn.dataset.addPkg = pkg.id;
        addBtn.textContent = '+ Add Sprint';
        actions.append(idLabel, addBtn);

        card.append(body, actions);
        return card;
      });
      grid.replaceChildren(...cards);

      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add-pkg]');
        if (!btn) return;
        const res = this.addPackage(btn.dataset.addPkg, 1);
        if (!res.ok) {
          const statusEl = document.getElementById('bundle-status');
          if (statusEl) statusEl.textContent = res.reason;
        }
      });
    }

    // Update "+ Add Sprint" disabled state when a package hits the 10-sprint cap.
    if (grid) {
      for (const btn of grid.querySelectorAll('[data-add-pkg]')) {
        const cur = this.bundle.get(btn.dataset.addPkg) || 0;
        btn.disabled = cur >= 10;
        btn.textContent = cur >= 10 ? 'Max (10)' : '+ Add Sprint';
        // The name starts with the words on the button, so voice control can find it (WCAG 2.5.3).
        btn.setAttribute('aria-label', `${btn.textContent}: ${this.getPackage(btn.dataset.addPkg).name}`);
      }
    }

    const summary = this.computeBundleSummary();
    const listEl = document.getElementById('bundle-items');
    if (listEl) {
      if (!summary.items.length) {
        const empty = document.createElement('div');
        empty.className = 'muted small';
        empty.textContent = 'No packages selected yet. Click "+ Add Sprint" or ask the assistant below.';
        listEl.replaceChildren(empty);
      } else {
        const rows = summary.items.map((it) => {
          const row = document.createElement('div');
          row.className = 'bundle-row';

          const info = document.createElement('div');
          const title = document.createElement('strong');
          title.textContent = it.name;
          const sub = document.createElement('div');
          sub.className = 'muted small';
          sub.append(`NAICS ${it.naics}`, makeSep(), `${it.lineHours} hrs`, makeSep(), `$${it.lineTotalUsd.toLocaleString()}`);
          info.append(title, sub);

          const controls = document.createElement('div');
          controls.className = 'qty-controls';

          const dec = document.createElement('button');
          dec.type = 'button';
          dec.className = 'qty-btn';
          dec.dataset.dec = it.id;
          dec.setAttribute('aria-label', `Decrease sprints for ${it.name}`);
          dec.textContent = '−';

          const count = document.createElement('span');
          count.className = 'qty-count';
          count.textContent = String(it.sprints);

          const inc = document.createElement('button');
          inc.type = 'button';
          inc.className = 'qty-btn';
          inc.dataset.inc = it.id;
          inc.disabled = it.sprints >= 10;
          inc.setAttribute('aria-label', `Increase sprints for ${it.name}`);
          inc.textContent = '+';

          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'qty-btn qty-remove';
          rm.dataset.remove = it.id;
          rm.setAttribute('aria-label', `Remove ${it.name} from SOW bundle`);
          rm.textContent = '×';

          controls.append(dec, count, inc, rm);
          row.append(info, controls);
          return row;
        });
        listEl.replaceChildren(...rows);
      }
    }

    const hrsEl = document.getElementById('bundle-hours');
    const weeksEl = document.getElementById('bundle-weeks');
    const totEl = document.getElementById('bundle-total');
    if (hrsEl) hrsEl.textContent = `${summary.totalHours} hrs`;
    if (weeksEl) weeksEl.textContent = `${summary.estimatedWeeks} sprint-wks`;
    if (totEl) totEl.textContent = `$${summary.totalUsd.toLocaleString()}`;

    const badgesEl = document.getElementById('bundle-thresholds');
    if (badgesEl) {
      const nodes = [];
      if (summary.itemCount === 0) {
        const badge = document.createElement('span');
        badge.className = 'threshold-pill neutral';
        badge.textContent = 'Add sprints to see which federal and Louisiana limits apply';
        nodes.push(badge);
      } else {
        const T = THRESHOLDS;
        const pill = (ok, yes, no) => {
          const el = document.createElement('span');
          el.className = `threshold-pill ${ok ? 'ok' : 'warn'}`;
          el.textContent = ok ? yes : no;
          nodes.push(el);
        };
        pill(summary.microPurchaseEligible, `Federal micro-purchase (up to ${usd(T.FEDERAL_MICRO_PURCHASE_USD)})`, `Over the ${usd(T.FEDERAL_MICRO_PURCHASE_USD)} federal micro-purchase limit`);
        if (summary.louisianaNoQuotesEligible) pill(true, `Louisiana: no quotes required (up to ${usd(T.LA_NO_QUOTES_USD)})`);
        else pill(summary.louisianaSmallPurchaseEligible, `Louisiana: three quotes (up to ${usd(T.LA_SMALL_PURCHASE_USD)})`, `Over the ${usd(T.LA_SMALL_PURCHASE_USD)} Louisiana small purchase limit`);
        pill(summary.simplifiedAcquisitionEligible, `Federal simplified acquisition (up to ${usd(T.FEDERAL_SIMPLIFIED_ACQUISITION_USD)})`, `Over the ${usd(T.FEDERAL_SIMPLIFIED_ACQUISITION_USD)} simplified acquisition limit`);
      }
      badgesEl.replaceChildren(...nodes);
    }

    const clearBtn = document.getElementById('btn-clear-bundle');
    if (clearBtn) clearBtn.disabled = summary.itemCount === 0;
    const copyBtn = document.getElementById('btn-copy-sow');
    if (copyBtn) copyBtn.disabled = summary.itemCount === 0;

    const demoNotice = document.getElementById('demo-notice');
    if (demoNotice) demoNotice.hidden = !this.demo;

    // Live shared-state strips, by the AI assistant and in the demo, so changes agents make show at once.
    const stripName = this.demo ? 'Demo bundle' : 'Live SOW Bundle';
    for (const liveStrip of document.querySelectorAll('[data-live-bundle]')) {
      if (summary.itemCount === 0) {
        liveStrip.textContent = `${stripName}: 0 sprints ($0) - shared in real time with the browser agent network.`;
      } else {
        const tier = summary.microPurchaseEligible
          ? 'within the federal micro-purchase limit'
          : summary.simplifiedAcquisitionEligible
            ? 'within the federal simplified acquisition limit'
            : 'formal RFP';
        liveStrip.textContent = `${stripName}: ${summary.itemCount} sprint${summary.itemCount === 1 ? '' : 's'}, ${summary.totalHours} hrs, $${summary.totalUsd.toLocaleString()} (${tier}).`;
      }
    }

    const bundleStatus = document.getElementById('bundle-status');
    if (bundleStatus && this._lastStatusAnnouncement) {
      bundleStatus.textContent = this._lastStatusAnnouncement;
      this._lastStatusAnnouncement = '';
    }

    const receiptEl = document.getElementById('latest-receipt');
    if (receiptEl && !this.latestRequest) {
      receiptEl.hidden = true;
      receiptEl.replaceChildren();
    } else if (receiptEl) {
      receiptEl.hidden = false;
      const strong = document.createElement('strong');
      strong.textContent = `${this.demo ? 'Demo request' : 'Scope request'} ready (${this.latestRequest.referenceId})`;
      const line1 = document.createElement('div');
      line1.append(`Org: ${this.latestRequest.agencyOrOrg}`, makeSep(), `Contact: ${this.latestRequest.contactName}`);
      const line2 = document.createElement('div');
      line2.append(
        `Total Estimate: $${this.latestRequest.totalUsd.toLocaleString()} (${this.latestRequest.totalHours} hrs)`,
        makeSep(),
        'Non-binding'
      );
      const line3 = document.createElement('p');
      receiptEl.replaceChildren(strong, line1, line2, line3);
      if (this.demo) {
        line3.textContent = 'Made-up details. Nothing was sent, and this request cannot be sent. A real one has a link here that emails it to BearSoft.';
      } else {
        line3.textContent = 'Nothing has been sent yet. This opens the request in your own email program:';
        const mail = document.createElement('a');
        mail.href = this.requestMailto();
        mail.className = 'receipt-mail';
        mail.textContent = 'Email this request to BearSoft';
        receiptEl.append(mail);
      }
    }

    if (focusRestore && listEl) {
      const target = listEl.querySelector(focusRestore) || document.getElementById('bundle-heading');
      if (target) {
        if (!target.hasAttribute('tabindex') && target.id === 'bundle-heading') target.tabIndex = -1;
        target.focus();
      }
    }
  }
}

export class CivicBidApp {
  static page = new CivicBidPage();
  static _initialized = false;

  static catalogData() {
    return structuredClone({
      vendor: VENDOR_PROFILE,
      catalog: CAPABILITY_PACKAGES,
      thresholdsUsd: THRESHOLDS,
      thresholdSources: THRESHOLD_SOURCES,
    });
  }

  static sampleQueries() {
    return [...SAMPLE_QUERIES];
  }

  static initDom() {
    if (typeof document === 'undefined' || CivicBidApp._initialized) return;
    const hasMainPage = Boolean(document.getElementById('catalog-grid') || document.getElementById('scope-form'));
    if (!hasMainPage) return;
    CivicBidApp._initialized = true;

    CivicBidApp.page.render();

    const bundleEl = document.getElementById('bundle-items');
    bundleEl?.addEventListener('click', (e) => {
      const dec = e.target.closest('[data-dec]');
      const inc = e.target.closest('[data-inc]');
      const rm = e.target.closest('[data-remove]');
      if (dec) {
        const id = dec.dataset.dec;
        const cur = CivicBidApp.page.bundle.get(id) || 0;
        const next = Math.max(0, cur - 1);
        CivicBidApp.page.updateQuantities([{ packageId: id, sprints: next }]);
        CivicBidApp.page.render(next > 0 ? `[data-dec="${id}"]` : '#bundle-heading');
      } else if (inc) {
        const id = inc.dataset.inc;
        const res = CivicBidApp.page.addPackage(id, 1);
        if (!res.ok) {
          const statusEl = document.getElementById('bundle-status');
          if (statusEl) statusEl.textContent = res.reason;
        }
        CivicBidApp.page.render(`[data-inc="${id}"]`);
      } else if (rm) {
        const id = rm.dataset.remove;
        CivicBidApp.page.updateQuantities([{ packageId: id, sprints: 0 }]);
        CivicBidApp.page.render('#bundle-heading');
      }
    });

    document.getElementById('btn-clear-bundle')?.addEventListener('click', () => {
      CivicBidApp.page.clearBundle();
      document.getElementById('bundle-heading')?.focus();
    });

    const copyBtn = document.getElementById('btn-copy-sow');
    copyBtn?.addEventListener('click', async () => {
      const md = CivicBidApp.page.formatSowMarkdown();
      try {
        await navigator.clipboard.writeText(md);
        const statusEl = document.getElementById('bundle-status');
        if (statusEl) statusEl.textContent = 'Copied SOW Markdown summary to clipboard.';
        copyBtn.textContent = 'Copied SOW';
        setTimeout(() => { copyBtn.textContent = 'Copy SOW Markdown'; }, 2000);
      } catch {
        const statusEl = document.getElementById('bundle-status');
        if (statusEl) statusEl.textContent = 'Clipboard permission unavailable in this browser context.';
      }
    });

    // Sample questions. Choosing one puts it in the message box, ready to send.
    const chipsContainer = document.getElementById('sample-queries');
    if (chipsContainer) {
      const chips = SAMPLE_QUERIES.map((query) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sample-chip';
        btn.textContent = query;
        btn.addEventListener('click', () => {
          const input = document.querySelector('#ns-input');
          if (!input) return;
          input.value = query;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.focus();
        });
        return btn;
      });
      chipsContainer.replaceChildren(...chips);
    }

    const form = document.getElementById('scope-form');
    const fb = document.getElementById('form-feedback');
    const fieldMap = {
      agencyOrOrg: 'input-org',
      contactName: 'input-name',
      contactEmail: 'input-email',
      procurementVehicle: 'input-vehicle',
    };

    const clearFieldErrors = () => {
      for (const id of Object.values(fieldMap)) {
        document.getElementById(id)?.removeAttribute('aria-invalid');
      }
    };

    form?.addEventListener('input', () => {
      clearFieldErrors();
      if (fb && !fb.classList.contains('ok')) {
        fb.textContent = '';
      }
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      clearFieldErrors();
      if (CivicBidApp.page.demo) {
        if (fb) {
          fb.className = 'form-feedback';
          fb.setAttribute('role', 'alert');
          fb.textContent = 'The demo is using this page. End the demo first, then prepare your own request.';
        }
        return;
      }
      const summary = CivicBidApp.page.computeBundleSummary();
      const res = CivicBidApp.page.submitScopeRequest({
        agencyOrOrg: document.getElementById('input-org').value,
        contactName: document.getElementById('input-name').value,
        contactEmail: document.getElementById('input-email').value,
        procurementVehicle: document.getElementById('input-vehicle').value,
        expectedVersion: CivicBidApp.page.version,
        expectedTotalUsd: summary.totalUsd,
      });
      if (!res.ok) {
        if (fb) {
          fb.className = 'form-feedback';
          fb.setAttribute('role', 'alert');
          fb.textContent = res.reason;
        }
        const badId = fieldMap[res.field];
        if (badId) {
          const el = document.getElementById(badId);
          el?.setAttribute('aria-invalid', 'true');
          el?.focus();
        }
      } else {
        if (fb) {
          fb.className = 'form-feedback ok';
          fb.setAttribute('role', 'status');
          fb.textContent = `Scope request ${res.referenceId} is ready. Email it below to send it.`;
        }
        form.reset();
      }
    });
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CivicBidApp.initDom());
  } else {
    CivicBidApp.initDom();
  }
}
