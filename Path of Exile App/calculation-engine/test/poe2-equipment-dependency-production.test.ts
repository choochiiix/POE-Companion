import assert from 'node:assert/strict';
import test from 'node:test';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';

const item = (sourceId: string, requiredStrength: number) => ({
  sourceId, slot: 'ring', requiredAttributes: { strength: requiredStrength }, requirementsKnown: true,
});
const source = (id: string, value: number, weaponSet?: number) => ({
  id, kind: 'equipment' as const, ...(weaponSet === undefined ? {} : { weaponSet }),
  modifiers: [{ id: `${id}:strength`, stat: 'strength' as const, kind: 'BASE' as const, value }],
});
const evaluate = (equipment: ReturnType<typeof item>[], sources: ReturnType<typeof source>[]) =>
  calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, character: { level: 1,
    baseAttributes: { strength: 10, dexterity: 10, intelligence: 10 } }, equipment, sources });

test('production requirements with a self-enabling item remain unknown', () => {
  const result = evaluate([item('equipment:self', 12)], [source('equipment:self', 2)]);
  assert.equal(result.requirements[0]?.status, 'unknown');
  assert.match(result.requirements[0]?.reasons.join(' ') ?? '', /self|circular/i);
});

test('production requirements reject a mutually enabling equipment cycle', () => {
  const result = evaluate([
    item('equipment:ring-a', 12),
    item('equipment:ring-b', 12),
  ], [source('equipment:ring-a', 2), source('equipment:ring-b', 2)]);
  assert.deepEqual(result.requirements.map(row => row.status), ['unknown', 'unknown']);
  assert.ok(result.requirements.every(row => /circular|cycle/i.test(row.reasons.join(' '))));
});

test('an inactive weapon set cannot make an active item requirement appear satisfied', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {}, weaponSet: 1,
    campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])),
    character: { level: 1, baseAttributes: { strength: 10, dexterity: 10, intelligence: 10 } },
    equipment: [{ ...item('equipment:active-ring', 12), slot: 'ring-one' }],
    sources: [source('equipment:inactive-provider', 2, 2)],
  });
  assert.equal(result.requirements[0]?.status, 'unmet');
});
