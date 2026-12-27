// CivicBid Exchange — Core catalog, live SOW bundle state, and UI renderer.
// Both the manual HTML page and the Open Agentic Web site-actions.js share CivicBidApp.page.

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
    setAsideEligible: ['Small Business', 'SDB', 'LA Hudson (SE)', 'LA SEBD'],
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
    setAsideEligible: ['Small Business', 'SDB', 'LA Hudson (SE)', 'LA SEBD'],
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
    setAsideEligible: ['Small Business', 'SDB', 'LA Hudson (SE)', 'LA SEBD'],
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
    setAsideEligible: ['Small Business', 'SDB', 'NTDC', 'LA Hudson (SE)'],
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
    setAsideEligible: ['Small Business', 'SDB', 'LA Hudson (SE)'],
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
    setAsideEligible: ['Small Business', 'SDB', 'NTDC', 'LA Hudson (SE)', 'LA SEBD'],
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
  capabilityStatementPdf: 'https://www.bearsoft.org/BearSoft-LLC-Capability-Statement.pdf',
  limitations: [
    'Cannot accept online credit card payments or bind a legal government contract on this page (scope requests are non-binding inquiries only).',
    'Does not hold a Top Secret / Facility Security Clearance (unclassified & CUI-ready workflows only).',
    'Cannot issue formal GSA Schedule quotes or custom negotiated hourly discounts automatically.',
  ],
};

class CivicBidPage {
  constructor() {
    this.bundle = new Map(); // packageId -> sprintCount (1..10)
    this.version = 0;
    this.requestSeq = 1001;
    this.latestRequest = null;
  }

  catalogIds() {
    return CAPABILITY_PACKAGES.map((p) => p.id);
  }

  getPackage(id) {
    return CAPABILITY_PACKAGES.find((p) => p.id === id) || null;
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
      });
    }

    return {
      items,
      itemCount: items.reduce((a, b) => a + b.sprints, 0),
      totalUsd,
      totalHours,
      estimatedWeeks: totalWeeks,
      microPurchaseEligible: totalUsd > 0 && totalUsd <= 10000,
      simplifiedAcquisitionEligible: totalUsd > 0 && totalUsd <= 250000,
    };
  }

  getState() {
    return {
      vendor: VENDOR_PROFILE,
      catalog: CAPABILITY_PACKAGES,
      bundle: this.computeBundleSummary(),
      version: this.version,
      latestRequest: this.latestRequest,
    };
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
    for (const u of updates) {
      if (!this.getPackage(u.packageId)) {
        return { ok: false, field: 'packageId', reason: `Unknown package id "${u.packageId}".` };
      }
      if (!Number.isInteger(u.sprints) || u.sprints < 0 || u.sprints > 10) {
        return { ok: false, field: 'sprints', reason: `Sprints for ${u.packageId} must be an integer from 0 to 10.` };
      }
    }
    for (const u of updates) {
      if (u.sprints === 0) this.bundle.delete(u.packageId);
      else this.bundle.set(u.packageId, u.sprints);
    }
    this.version += 1;
    this.render();
    return {
      ok: true,
      bundle: this.computeBundleSummary(),
      version: this.version,
    };
  }

  checkScopeRequest(args) {
    const summary = this.computeBundleSummary();
    if (summary.items.length === 0) {
      return { ok: false, field: 'bundle', reason: 'The SOW scope bundle is empty. Add at least one capability package first.' };
    }
    const org = String(args?.agencyOrOrg || '').trim();
    const name = String(args?.contactName || '').trim();
    const email = String(args?.contactEmail || '').trim();
    if (!org) return { ok: false, field: 'agencyOrOrg', reason: 'Agency or organization name is required.' };
    if (!name) return { ok: false, field: 'contactName', reason: 'Contact name is required.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, field: 'contactEmail', reason: 'A valid work email address is required.' };
    }
    if (args?.expectedVersion !== undefined && args.expectedVersion !== this.version) {
      return {
        ok: false,
        field: 'expectedVersion',
        reason: `Bundle changed since you last read it (expected version ${args.expectedVersion}, current version ${this.version}). Read website_get_catalog_state again.`,
      };
    }
    if (args?.expectedTotalUsd !== undefined && args.expectedTotalUsd !== summary.totalUsd) {
      return {
        ok: false,
        field: 'expectedTotalUsd',
        reason: `Bundle total changed (expected $${args.expectedTotalUsd}, actual $${summary.totalUsd}). Confirm the updated total first.`,
      };
    }

    return {
      ok: true,
      summary,
      agencyOrOrg: org,
      contactName: name,
      contactEmail: email,
      procurementVehicle:
        String(args?.procurementVehicle || 'Micro-Purchase / Simplified Acquisition').trim(),
    };
  }

  submitScopeRequest(args) {
    const check = this.checkScopeRequest(args);
    if (!check.ok) return check;

    const refId = `SOW-2026-${this.requestSeq++}`;
    const receipt = {
      ok: true,
      referenceId: refId,
      status: 'SUBMITTED_DEMO_INQUIRY',
      bindingContract: false,
      submittedAt: new Date().toISOString(),
      agencyOrOrg: check.agencyOrOrg,
      contactName: check.contactName,
      contactEmail: check.contactEmail,
      procurementVehicle: check.procurementVehicle,
      items: check.summary.items,
      totalUsd: check.summary.totalUsd,
      totalHours: check.summary.totalHours,
      vendorUei: VENDOR_PROFILE.uei,
      vendorCage: VENDOR_PROFILE.cage,
    };

    this.latestRequest = receipt;
    this.bundle.clear();
    this.version += 1;
    this.render();
    return receipt;
  }

  render() {
    if (typeof document === 'undefined') return;
    const grid = document.getElementById('catalog-grid');
    if (grid && !grid.dataset.rendered) {
      grid.dataset.rendered = 'true';
      grid.innerHTML = CAPABILITY_PACKAGES.map(
        (pkg) => `<article class="pkg-card" data-pkg-id="${pkg.id}">
          <div>
            <div class="pkg-top">
              <h3>${pkg.name}</h3>
              <span class="price-pill">$${pkg.priceUsd.toLocaleString()}</span>
            </div>
            <div class="pkg-meta">
              <span class="meta-tag">NAICS ${pkg.naics}</span>
              <span class="meta-tag">${pkg.hours} hrs · ${pkg.durationWeeks} wks</span>
              <span class="meta-tag">WCAG 2.2 AA / 508</span>
            </div>
            <p class="pkg-desc">${pkg.description}</p>
            <ul class="pkg-deliverables">
              ${pkg.deliverables.map((d) => `<li>${d}</li>`).join('')}
            </ul>
          </div>
          <div class="pkg-actions">
            <span class="muted small">ID: <code>${pkg.id}</code></span>
            <button type="button" class="btn-add" data-add-pkg="${pkg.id}">+ Add Sprint</button>
          </div>
        </article>`
      ).join('');

      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-add-pkg]');
        if (btn) this.addPackage(btn.dataset.addPkg, 1);
      });
    }

    const summary = this.computeBundleSummary();
    const listEl = document.getElementById('bundle-items');
    if (listEl) {
      if (!summary.items.length) {
        listEl.innerHTML = '<div class="muted small">No packages selected yet. Click "+ Add Sprint" or ask the assistant below.</div>';
      } else {
        listEl.innerHTML = summary.items
          .map(
            (it) => `<div class="bundle-row">
              <div>
                <strong>${it.name}</strong>
                <div class="muted small">NAICS ${it.naics} · ${it.lineHours} hrs · $${it.lineTotalUsd.toLocaleString()}</div>
              </div>
              <div class="qty-controls">
                <button type="button" class="qty-btn" data-dec="${it.id}" aria-label="Decrease ${it.name}">−</button>
                <span>${it.sprints}</span>
                <button type="button" class="qty-btn" data-inc="${it.id}" aria-label="Increase ${it.name}">+</button>
              </div>
            </div>`
          )
          .join('');
      }
    }

    const hrsEl = document.getElementById('bundle-hours');
    const totEl = document.getElementById('bundle-total');
    if (hrsEl) hrsEl.textContent = `${summary.totalHours} hrs`;
    if (totEl) totEl.textContent = `$${summary.totalUsd.toLocaleString()}`;

    const receiptEl = document.getElementById('latest-receipt');
    if (receiptEl && this.latestRequest) {
      receiptEl.hidden = false;
      receiptEl.innerHTML = `<strong>Demo Scope Request Logged (${this.latestRequest.referenceId})</strong>
        <div>Org: ${this.latestRequest.agencyOrOrg} · Contact: ${this.latestRequest.contactName}</div>
        <div>Total Estimate: $${this.latestRequest.totalUsd.toLocaleString()} (${this.latestRequest.totalHours} hrs) · Non-binding demo inquiry.</div>`;
    }
  }
}

export class CivicBidApp {
  static page = new CivicBidPage();

  static catalogData() {
    return {
      vendor: VENDOR_PROFILE,
      catalog: CAPABILITY_PACKAGES,
    };
  }

  static initDom() {
    if (typeof document === 'undefined') return;
    CivicBidApp.page.render();

    const bundleEl = document.getElementById('bundle-items');
    bundleEl?.addEventListener('click', (e) => {
      const dec = e.target.closest('[data-dec]');
      const inc = e.target.closest('[data-inc]');
      if (dec) {
        const cur = CivicBidApp.page.bundle.get(dec.dataset.dec) || 0;
        CivicBidApp.page.updateQuantities([{ packageId: dec.dataset.dec, sprints: Math.max(0, cur - 1) }]);
      } else if (inc) {
        CivicBidApp.page.addPackage(inc.dataset.inc, 1);
      }
    });

    const form = document.getElementById('scope-form');
    const fb = document.getElementById('form-feedback');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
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
        fb.className = 'form-feedback';
        fb.textContent = res.reason;
      } else {
        fb.className = 'form-feedback ok';
        fb.textContent = `Submitted non-binding scope inquiry ${res.referenceId}.`;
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
