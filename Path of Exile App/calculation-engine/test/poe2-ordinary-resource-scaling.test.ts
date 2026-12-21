import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapOrdinaryResourceScaling } from '../poe2/ordinary-resource-scaling.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const campaignRewards = Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState;
const modifiers = ['24039', '36564', '46644'].flatMap(id => tree.nodes[id].stats.flatMap((line: string) =>
  mapOrdinaryResourceScaling(line, id) ?? []));
const input = { version: 1 as const, ruleset: poe2Rules.id, pools: { life: 803, mana: 100, spirit: 100, energyShield: 50 },
  campaignRewards, sources: [{ id: 'tree', kind: 'passive' as const, modifiers }] };

test('pinned life scaling uses complete units of final maximum life', () => {
  assert.equal(modifiers.length, 3);
  const result = calculatePoe2(input);
  assert.equal(result.resources.energyShield.value, 150);
  assert.equal(result.resources.mana.value, 233);
  assert.equal(result.resources.spirit.value, 132);
  const increased = calculatePoe2({ ...input, sources: [...input.sources, { id: 'life', kind: 'passive',
    modifiers: [{ id: 'life', stat: 'life', kind: 'INC', value: 25 }] }] });
  assert.equal(increased.resources.life.value, 1004);
  assert.equal(increased.resources.energyShield.value, 175);
});

test('unknown life blocks dependent resources and invalid cycles are rejected', () => {
  const result = calculatePoe2({ ...input, sources: [...input.sources, { id: 'unknown', kind: 'passive',
    modifiers: [], unsupportedIssues: [{ effect: 'Unknown life', domains: ['life'] }] }] });
  assert.equal(result.validity['resources.energyShield']?.status, 'unsupported');
  assert.equal(result.validity['resources.mana']?.status, 'unsupported');
  assert.equal(result.validity['resources.spirit']?.status, 'unsupported');
  assert.throws(() => calculatePoe2({ ...input, sources: [{ id: 'cycle', kind: 'passive', modifiers: [{
    id: 'cycle', stat: 'life', kind: 'BASE', value: 1, perResource: { resource: 'life', divisor: 1 },
  }] }] }), TypeError);
  assert.equal(mapOrdinaryResourceScaling('+1 to Maximum Life per 8 Maximum Life', 'cycle'), undefined);
  assert.equal(mapOrdinaryResourceScaling('+1 to Maximum Spirit per 0 Maximum Life', 'bad'), undefined);
});
