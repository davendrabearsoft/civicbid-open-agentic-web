import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CivicBidApp } from '../script.js';
import { registerActions } from '../site-actions.js';
import { registerActions as registerBridgeActions } from '../bridge/bridge-actions.js';
import { AssistantMount } from '../site.js';
import { parseHocon } from '../runtime/hocon.js';
import { DEMO_TURNS, ScriptedModel, readResult } from '../demo-script.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function collectRegistry(regFn) {
  const map = new Map();
  regFn({ register: (def) => map.set(def.name, def) });
  return map;
}

test('Site actions register all 5 manifest tools with grounded state, fit evaluator, and human confirmation', () => {
  CivicBidApp.page.reset();
  const actions = collectRegistry(registerActions);
  assert.deepEqual(
    Array.from(actions.keys()).sort(),
    [
      'add_scope_package',
      'evaluate_procurement_fit',
      'get_catalog_state',
      'submit_scope_request',
      'update_scope_quantities',
    ]
  );

  assert.equal(actions.get('get_catalog_state').effect, 'read');
  assert.equal(actions.get('evaluate_procurement_fit').effect, 'read');
  assert.equal(actions.get('add_scope_package').effect, 'write');
  assert.equal(actions.get('update_scope_quantities').effect, 'write');
  assert.equal(actions.get('submit_scope_request').effect, 'irreversible');

  // Official OAW write-action guard phrase check
  assert.match(actions.get('add_scope_package').description, /only when the visitor asks/i);
  assert.match(actions.get('update_scope_quantities').description, /only when the visitor asks/i);

  // Fresh read state returns cloned copies (immutable against caller mutation)
  const state0 = actions.get('get_catalog_state').execute();
  assert.equal(state0.vendor.uei, 'JTRCK2RAKGM8');
  assert.equal(state0.vendor.cage, '28XQ6');
  assert.equal(state0.catalog.length, 6);
  state0.vendor.legalName = 'TAMPERED';
  assert.equal(actions.get('get_catalog_state').execute().vendor.legalName, 'BearSoft LLC');

  // Deterministic procurement fit evaluation
  const microFit = actions.get('evaluate_procurement_fit').execute({
    maxBudgetUsd: 8000,
    requireSection508: true,
  });
  assert.equal(microFit.ok, true);
  assert.equal(microFit.matchingCount, 3);
  assert.equal(microFit.matchingPackages.every((p) => p.priceUsd <= 8000 && p.section508 && p.microPurchaseEligible), true);

  // Add package -> updates version & total
  const added = actions.get('add_scope_package').execute({
    packageId: 'm365-power-sprint',
    sprints: 1,
  });
  assert.equal(added.ok, true);
  assert.equal(added.bundle.totalUsd, 8500);
  assert.equal(added.bundle.microPurchaseEligible, true);

  // Update quantity
  const updated = actions.get('update_scope_quantities').execute({
    items: [
      { packageId: 'm365-power-sprint', sprints: 1 },
      { packageId: 'wcag-508-remediation', sprints: 1 },
    ],
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.bundle.totalUsd, 15000);
  assert.equal(updated.bundle.microPurchaseEligible, true, '$15,000 is exactly at the limit, which counts as within it');
  assert.equal(updated.bundle.louisianaNoQuotesEligible, true);

  // Confirmation dialog reviewDetails includes Destination, Org, Total Estimate
  const dialog = AssistantMount.dialogContent({
    action: 'submit_scope_request',
    origin: 'https://civicbid.example',
    effect: 'irreversible',
    arguments: {
      agencyOrOrg: 'Louisiana Dept. of Health',
      contactName: 'Jane Doe',
      contactEmail: 'jane.doe@agency.gov',
      expectedVersion: updated.version,
    },
  });
  assert.equal(dialog.refusal, undefined);
  assert.equal(dialog.details.Site, 'https://civicbid.example');
  assert.equal(dialog.details.Organization, 'Louisiana Dept. of Health');
  assert.match(dialog.details['Total Estimate'], /\$15,000/);

  // Confirmed submission logs receipt and resets bundle
  const submitted = actions.get('submit_scope_request').execute({
    agencyOrOrg: 'Louisiana Dept. of Health',
    contactName: 'Jane Doe',
    contactEmail: 'jane.doe@agency.gov',
    procurementVehicle: '   ',
    expectedVersion: updated.version,
  });
  assert.equal(submitted.ok, true);
  assert.match(submitted.referenceId, /^SOW-\d{4}-[A-Z2-9]{6}$/);
  assert.equal(submitted.procurementVehicle, 'Not decided yet');
  assert.equal(submitted.sentToVendor, false);
  assert.equal(submitted.bindingContract, false);
  assert.equal(CivicBidApp.page.computeBundleSummary().items.length, 0);

  // The email carries the whole request, and what the assistant reads later has no contact details.
  const mail = CivicBidApp.page.requestMailto();
  assert.ok(mail.startsWith('mailto:davendra@bearsoft.org?subject='));
  const body = decodeURIComponent(mail.split('&body=')[1]);
  for (const part of [submitted.referenceId, 'Louisiana Dept. of Health', 'jane.doe@agency.gov', '$15,000']) assert.ok(body.includes(part), part);
  const later = actions.get('get_catalog_state').execute().latestRequest;
  assert.equal(later.referenceId, submitted.referenceId);
  assert.equal('contactName' in later || 'contactEmail' in later, false);
});

test('Purchase limits are the current ones, and each total lands in the right one', () => {
  const page = CivicBidApp.page;
  page.reset();
  const { thresholdsUsd, thresholdSources } = page.evaluateProcurementFit({});
  // FAR 2.101 since October 1, 2025, and Louisiana JML 25-104 since September 16, 2025.
  assert.deepEqual(thresholdsUsd, {
    FEDERAL_MICRO_PURCHASE_USD: 15000,
    LA_NO_QUOTES_USD: 30000,
    LA_SMALL_PURCHASE_USD: 60000,
    FEDERAL_SIMPLIFIED_ACQUISITION_USD: 350000,
  });
  assert.match(thresholdSources.federal.url, /acquisition\.gov/);
  assert.match(thresholdSources.louisiana.url, /louisiana\.gov/);
  const at = (items) => {
    page.reset();
    page.updateQuantities(items.map(([packageId, sprints]) => ({ packageId, sprints })));
    const b = page.computeBundleSummary();
    return [b.totalUsd, b.microPurchaseEligible, b.louisianaNoQuotesEligible, b.louisianaSmallPurchaseEligible, b.simplifiedAcquisitionEligible];
  };
  assert.deepEqual(at([['legacy-api-bridge', 1], ['wcag-508-remediation', 1]]), [18500, false, true, true, true]);
  assert.deepEqual(at([['cloud-hosting-hardening', 4]]), [30000, false, true, true, true]);
  assert.deepEqual(at([['legacy-api-bridge', 5]]), [60000, false, false, true, true]);
  assert.deepEqual(at([['legacy-api-bridge', 6]]), [72000, false, false, false, true]);
  assert.equal(at([['legacy-api-bridge', 10], ['private-ai-rag-pilot', 10], ['m365-power-sprint', 10]])[4], true);
  assert.equal(at([['legacy-api-bridge', 10], ['private-ai-rag-pilot', 10], ['m365-power-sprint', 10], ['rapid-discovery-prototype', 1]])[4], false);
  assert.equal(page.evaluateProcurementFit({ setAside: 'NTDC' }).ok, false);
  page.reset();
});

test('Reference numbers differ between visitors', () => {
  const page = CivicBidApp.page;
  const made = new Set();
  for (let i = 0; i < 50; i += 1) {
    page.reset();
    page.addPackage('m365-power-sprint', 1);
    made.add(page.submitScopeRequest({ agencyOrOrg: 'Agency', contactName: 'Jane Doe', contactEmail: 'jane@example.gov', expectedVersion: page.version }).referenceId);
  }
  assert.equal(made.size, 50);
  page.reset();
});

test('The guided demo keeps the visitor\'s own bundle and request, and its request cannot be emailed', () => {
  const page = CivicBidApp.page;
  const request = { agencyOrOrg: 'Agency', contactName: 'Jane Doe', contactEmail: 'jane@example.gov' };
  page.reset();
  page.addPackage('m365-power-sprint', 1);
  const mine = page.submitScopeRequest({ ...request, expectedVersion: page.version });
  page.addPackage('legacy-api-bridge', 2);
  const before = page.version;

  page.beginDemo();
  assert.equal(page.computeBundleSummary().itemCount, 0);
  assert.equal(page.latestRequest, null);
  page.addPackage('wcag-508-remediation', 1);
  assert.equal(page.checkScopeRequest({ ...request, expectedVersion: before }).field, 'expectedVersion', 'what was read before the demo is out of date');
  const demo = page.submitScopeRequest({ ...request, expectedVersion: page.version });
  assert.match(demo.nextStep, /cannot be sent/);
  assert.equal(page.requestMailto(), '');

  page.endDemo();
  assert.deepEqual([...page.bundle], [['legacy-api-bridge', 2]]);
  assert.equal(page.latestRequest.referenceId, mine.referenceId);
  assert.match(page.requestMailto(), /^mailto:/);
  assert.ok(page.version > before);
  page.reset();
});

test('The demo script calls only tools the published network gives that agent', async () => {
  const net = JSON.parse(fs.readFileSync(path.join(rootDir, 'civicbid_exchange.network.json'), 'utf8'));
  const toolsOf = (name) => net.tools.find((t) => t.name === name).tools.map((tool) => ({ function: { name: tool } }));
  const model = new ScriptedModel();
  const ask = async (agent, content) => {
    const { toolCalls } = await model.chat({ messages: [{ role: 'user', content }], tools: toolsOf(agent) });
    return toolCalls[0].function;
  };
  const first = [];
  for (model.turn = 0; model.turn < DEMO_TURNS.length; model.turn += 1) first.push((await ask('civicbid_assistant', DEMO_TURNS[model.turn])).name);
  assert.deepEqual(first, ['website_evaluate_procurement_fit', 'website_add_scope_package', 'compliance_reviewer']);
  assert.equal((await ask('compliance_reviewer', 'Prepare a scope request.')).name, 'website_get_catalog_state');
  await assert.rejects(model.chat({ messages: [{ role: 'user', content: 'x' }], tools: [{ function: { name: 'other' } }] }), /does not give this agent/);
  assert.deepEqual(readResult('Error from tool x: Bundle is empty.'), { status: 'refused', value: { ok: false, reason: 'Bundle is empty.' } });
});

test('Validation guards refuse invalid inputs, duplicates, nulls, caps, and stale versions cleanly', () => {
  CivicBidApp.page.reset();

  // Empty bundle refusal
  const emptySubmit = CivicBidApp.page.checkScopeRequest({
    agencyOrOrg: 'Agency',
    contactName: 'Jane Doe',
    contactEmail: 'jane@agency.gov',
    expectedVersion: 0,
  });
  assert.equal(emptySubmit.ok, false);
  assert.equal(emptySubmit.field, 'bundle');

  // Null item and duplicate packageId in updateQuantities
  const nullItem = CivicBidApp.page.updateQuantities([null]);
  assert.equal(nullItem.ok, false);
  assert.equal(nullItem.field, 'items');

  const dupItem = CivicBidApp.page.updateQuantities([
    { packageId: 'm365-power-sprint', sprints: 1 },
    { packageId: 'm365-power-sprint', sprints: 2 },
  ]);
  assert.equal(dupItem.ok, false);
  assert.equal(dupItem.field, 'items');

  // Max 10 sprint cap
  assert.equal(CivicBidApp.page.addPackage('m365-power-sprint', 10).ok, true);
  const overCap = CivicBidApp.page.addPackage('m365-power-sprint', 1);
  assert.equal(overCap.ok, false);
  assert.equal(overCap.field, 'sprints');

  // Missing expectedVersion, stale version, mismatched expectedTotalUsd, control chars, bad email
  const missingVer = CivicBidApp.page.checkScopeRequest({
    agencyOrOrg: 'Agency',
    contactName: 'Jane Doe',
    contactEmail: 'jane@agency.gov',
  });
  assert.equal(missingVer.ok, false);
  assert.equal(missingVer.field, 'expectedVersion');

  const badTotal = CivicBidApp.page.checkScopeRequest({
    agencyOrOrg: 'Agency',
    contactName: 'Jane Doe',
    contactEmail: 'jane@agency.gov',
    expectedVersion: CivicBidApp.page.version,
    expectedTotalUsd: 999,
  });
  assert.equal(badTotal.ok, false);
  assert.equal(badTotal.field, 'expectedTotalUsd');

  const badEmail = CivicBidApp.page.checkScopeRequest({
    agencyOrOrg: 'Agency',
    contactName: 'Jane Doe',
    contactEmail: 'not-an-email',
    expectedVersion: CivicBidApp.page.version,
  });
  assert.equal(badEmail.ok, false);
  assert.equal(badEmail.field, 'contactEmail');

  const ctrlChars = CivicBidApp.page.checkScopeRequest({
    agencyOrOrg: 'Agency\nInjected',
    contactName: 'Jane Doe',
    contactEmail: 'jane@agency.gov',
    expectedVersion: CivicBidApp.page.version,
  });
  assert.equal(ctrlChars.ok, false);
  assert.equal(ctrlChars.field, 'agencyOrOrg');

  // SOW Markdown export works cleanly
  assert.match(CivicBidApp.page.formatSowMarkdown(), /BearSoft LLC/);
  assert.match(CivicBidApp.page.formatSowMarkdown(), /\$85,000/);
});

test('Public action bridge shares read-only catalog and procurement fit with full bundle schema', () => {
  const bridge = collectRegistry(registerBridgeActions);
  assert.deepEqual(Array.from(bridge.keys()).sort(), ['evaluate_procurement_fit', 'get_catalog_state']);

  const catDef = bridge.get('get_catalog_state');
  assert.equal(catDef.effect, 'read');
  assert.equal(catDef.availability, 'bridge');
  assert.deepEqual(catDef.callerOrigins, ['*']);
  const catResult = catDef.execute();
  assert.equal(catResult.catalog.length, 6);
  assert.equal(catResult.vendor.legalName, 'BearSoft LLC');
  assert.equal(catResult.bundle.estimatedWeeks, 0);
  assert.equal(catResult.bundle.microPurchaseEligible, false);
  assert.equal(catResult.bundle.simplifiedAcquisitionEligible, false);
  assert.equal(catResult.mode, 'public-read-bridge');

  const fitDef = bridge.get('evaluate_procurement_fit');
  assert.equal(fitDef.effect, 'read');
  assert.equal(fitDef.availability, 'bridge');
  assert.deepEqual(fitDef.callerOrigins, ['*']);
  const fitResult = fitDef.execute({ naicsCode: '541512' });
  assert.equal(fitResult.ok, true);
  assert.equal(fitResult.matchingCount, 2);
});

test('Published manifest, network artifacts, and source XSS hygiene align', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'agent-manifest.json'), 'utf8'));
  const net = JSON.parse(fs.readFileSync(path.join(rootDir, 'civicbid_exchange.network.json'), 'utf8'));
  assert.equal(manifest.networks[0].name, 'civicbid_exchange');
  assert.equal(manifest.networks[0].front_man, 'civicbid_assistant');
  assert.equal(net.tools[0].name, 'civicbid_assistant');
  assert.equal(net.tools[1].name, 'compliance_reviewer');
  assert.ok(net.tools[1].tools.includes('website_add_scope_package'));
  assert.ok(net.tools[1].tools.includes('website_submit_scope_request'));
  assert.ok(net.tools[1].instructions.includes('Do not call render_cruse.'));

  // The .hocon file is the one to edit. The others must match it.
  const source = parseHocon(fs.readFileSync(path.join(rootDir, 'civicbid_exchange.hocon'), 'utf8').replaceAll('\r\n', '\n'));
  assert.deepEqual(net.metadata, source.metadata);
  assert.deepEqual(net.commondefs, source.commondefs);
  assert.deepEqual(net.tools.slice(0, 2), source.tools);
  assert.deepEqual(manifest.networks[0].sample_queries, source.metadata.sample_queries);
  assert.deepEqual(CivicBidApp.sampleQueries(), source.metadata.sample_queries);
  assert.equal(manifest.networks[0].description, source.metadata.description);

  // Ensure zero innerHTML usage in our custom application scripts
  for (const file of ['script.js', 'site.js', 'site-actions.js', 'demo.js', 'demo-script.js', 'inspector.js', 'inspector.html']) {
    const src = fs.readFileSync(path.join(rootDir, file), 'utf8');
    assert.equal(src.includes('.innerHTML'), false, `${file} must not use .innerHTML`);
  }
});
