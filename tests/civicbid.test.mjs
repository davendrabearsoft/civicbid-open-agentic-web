import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CivicBidApp } from '../script.js';
import { registerActions } from '../site-actions.js';
import { registerActions as registerBridgeActions } from '../bridge/bridge-actions.js';
import { AssistantMount } from '../site.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function collectRegistry(regFn) {
  const map = new Map();
  regFn({ register: (def) => map.set(def.name, def) });
  return map;
}

test('Site actions register all 4 manifest tools with grounded state & human confirmation', () => {
  const actions = collectRegistry(registerActions);
  assert.deepEqual(
    Array.from(actions.keys()).sort(),
    ['add_scope_package', 'get_catalog_state', 'submit_scope_request', 'update_scope_quantities']
  );

  assert.equal(actions.get('get_catalog_state').effect, 'read');
  assert.equal(actions.get('add_scope_package').effect, 'write');
  assert.equal(actions.get('update_scope_quantities').effect, 'write');
  assert.equal(actions.get('submit_scope_request').effect, 'irreversible');

  // Fresh read state
  const state0 = actions.get('get_catalog_state').execute();
  assert.equal(state0.vendor.uei, 'JTRCK2RAKGM8');
  assert.equal(state0.vendor.cage, '28XQ6');
  assert.equal(state0.catalog.length, 6);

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
  assert.equal(updated.bundle.microPurchaseEligible, false);
  assert.equal(updated.bundle.simplifiedAcquisitionEligible, true);

  // Stale expectedVersion must be refused before any mutation
  const stale = actions.get('submit_scope_request').execute({
    agencyOrOrg: 'Louisiana Dept. of Health',
    contactName: 'Jane Doe',
    contactEmail: 'jane.doe@agency.gov',
    expectedVersion: updated.version - 1,
    expectedTotalUsd: 15000,
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.field, 'expectedVersion');

  // Confirmation dialog reviewDetails returns readable details on valid submission
  const dialog = AssistantMount.dialogContent({
    action: 'submit_scope_request',
    origin: 'https://civicbid.example',
    effect: 'irreversible',
    arguments: {
      agencyOrOrg: 'Louisiana Dept. of Health',
      contactName: 'Jane Doe',
      contactEmail: 'jane.doe@agency.gov',
      expectedVersion: updated.version,
      expectedTotalUsd: 15000,
    },
  });
  assert.equal(dialog.refusal, undefined);
  assert.equal(dialog.details.Organization, 'Louisiana Dept. of Health');
  assert.match(dialog.details['Total Estimate'], /\$15,000/);

  // Confirmed submission logs receipt and resets bundle
  const submitted = actions.get('submit_scope_request').execute({
    agencyOrOrg: 'Louisiana Dept. of Health',
    contactName: 'Jane Doe',
    contactEmail: 'jane.doe@agency.gov',
    expectedVersion: updated.version,
    expectedTotalUsd: 15000,
  });
  assert.equal(submitted.ok, true);
  assert.match(submitted.referenceId, /^SOW-2026-/);
  assert.equal(submitted.bindingContract, false);
  assert.equal(CivicBidApp.page.computeBundleSummary().items.length, 0);
});

test('Public action bridge shares read-only catalog with wildcard callerOrigins', () => {
  const bridge = collectRegistry(registerBridgeActions);
  assert.deepEqual(Array.from(bridge.keys()), ['get_catalog_state']);
  const def = bridge.get('get_catalog_state');
  assert.equal(def.effect, 'read');
  assert.equal(def.availability, 'bridge');
  assert.deepEqual(def.callerOrigins, ['*']);
  const result = def.execute();
  assert.equal(result.catalog.length, 6);
  assert.equal(result.vendor.legalName, 'BearSoft LLC');
});

test('Published manifest and compiled network artifacts exist and align', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'agent-manifest.json'), 'utf8'));
  const net = JSON.parse(fs.readFileSync(path.join(rootDir, 'civicbid_exchange.network.json'), 'utf8'));
  assert.equal(manifest.networks[0].name, 'civicbid_exchange');
  assert.equal(manifest.networks[0].front_man, 'civicbid_assistant');
  assert.equal(net.tools[0].name, 'civicbid_assistant');
  assert.equal(net.tools[1].name, 'compliance_reviewer');
});
