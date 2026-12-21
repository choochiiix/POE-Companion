import test from 'node:test';
import assert from 'node:assert/strict';
import { checkItemPassiveSweep } from './poe2-phase33-item-passive-gate.mjs';

const supported = { id: 'a', statId: 'life', min: 1, max: 2,
  disposition: 'supported-global-context', runtimeMapping: { stat: 'life' } };
test('source gate rejects missing mapping, omitted source, mismatch and unsafe acceptance', () => {
  assert.deepEqual(checkItemPassiveSweep(['a'], [supported]), []);
  for (const row of [{ ...supported, runtimeMapping: undefined }, { ...supported, mismatch: true },
    { ...supported, unsafe: true }, { ...supported, min: 3 }, { ...supported, disposition: 'unreviewed' }])
    assert.ok(checkItemPassiveSweep(['a'], [row]).length);
  assert.ok(checkItemPassiveSweep(['a'], []).length);
  assert.ok(checkItemPassiveSweep(['a'], [supported, supported]).length);
});
test('deferred effects require safety evidence', () => {
  const deferred = { id: 'a', disposition: 'deferred-recovery' };
  assert.ok(checkItemPassiveSweep(['a'], [deferred]).length);
  assert.deepEqual(checkItemPassiveSweep(['a'], [{ ...deferred, safety: 'recovery independence test' }]), []);
});

import { addLineModifiers } from '../renderer/src/features/poe2/calculations-adapter.ts';
import { calculatePoe2 } from '../calculation-engine/poe2/engine.ts';
import { poe2Rules } from '../calculation-engine/poe2/rules.ts';
import { poe2CampaignRewardIds } from '../calculation-engine/poe2/model.ts';

test('runtime-independent domains preserve life while unknown effects block it', () => {
  const base = { version: 1, ruleset: poe2Rules.id, pools: {},
    character: { className: 'Ranger', level: 1, baseAttributes: { strength: 7, dexterity: 15, intelligence: 7 },
      baseLife: 16, baseMana: 30 },
    campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) };
  const life = sources => calculatePoe2({ ...base, sources }).validity['resources.life'].status;
  const baseline = life([]);
  for (const domain of ['recovery', 'minion', 'ailment', 'movement', 'duration', 'area', 'stunThreshold']) {
    assert.equal(life([{ id: domain, modifiers: [], unsupportedIssues: [{ effect: domain, domains: [domain] }] }]), baseline, domain);
  }
  assert.notEqual(life([{ id: 'unknown', modifiers: [], unsupportedIssues: [{ effect: 'unknown', domains: [] }] }]), baseline);
  const modifiers = [], unsupported = [], issues = [];
  addLineModifiers(modifiers, unsupported, '10% increased Life Regeneration Rate', 'tree', undefined, issues);
  assert.equal(issues[0]?.domains[0], 'recovery');
  assert.deepEqual(unsupported, []);
});
