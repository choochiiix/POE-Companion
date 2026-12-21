import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { poe2CampaignRewardIds } from '../poe2/model.ts';
import type { Poe2CampaignRewardState } from '../poe2/model.ts';

const input = {
  version: 1 as const, ruleset: poe2Rules.id, pools: { mana: 250 },
  character: { level: 10, baseAttributes: { strength: 30, dexterity: 19, intelligence: 40 } },
  campaignRewards: Object.fromEntries(poe2CampaignRewardIds.map(id => [id, 'absent'])) as Poe2CampaignRewardState,
  skill: { id: 'spell', kind: 'spell' as const, baseTime: 1, baseCritChance: 0,
    damage: { physical: { min: 100, max: 100 } } },
  sources: [{ id: 'tree', kind: 'passive' as const, modifiers: [
    { id: 'mana-scaling', stat: 'spellDamage' as const, kind: 'INC' as const, value: 3,
      perResource: { resource: 'mana' as const, divisor: 100 } },
    { id: 'attribute-scaling', stat: 'damage' as const, kind: 'INC' as const, value: 2,
      lowestAttribute: { divisor: 5 } },
  ] }],
};

test('mana and lowest attribute scale damage in complete units', () => {
  assert.equal(calculatePoe2(input).offence?.averageHit, 112);
  const result = calculatePoe2({ ...input, pools: { mana: 300 },
    character: { ...input.character, baseAttributes: { strength: 30, dexterity: 20, intelligence: 40 } } });
  assert.equal(result.offence?.averageHit, 117);
});

test('unknown scaling inputs block offence', () => {
  const result = calculatePoe2({ ...input, character: { level: 10 } });
  assert.equal(result.validity['offence.averageHit']?.status, 'unsupported');
});

test('resource scaling cannot modify its own input', () => {
  assert.throws(() => calculatePoe2({ ...input, sources: [{ id: 'invalid', kind: 'passive',
    modifiers: [{ id: 'cycle', stat: 'mana', kind: 'INC', value: 10,
      perResource: { resource: 'mana', divisor: 100 } }] }] }), TypeError);
});

test('equipped body armour percentage grants a rounded-up flat life bonus', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { life: 100, energyShield: 0 },
    sources: [
      { id: 'body', kind: 'equipment', equipmentClass: 'Body Armour', defenceKnown: true,
        modifiers: [{ id: 'es', stat: 'energyShield', kind: 'BASE',
        value: 123, equipmentDefence: { itemClass: 'Body Armour', itemId: 'body' } }] },
      { id: 'tree', kind: 'passive', modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 1,
        perEquippedDefence: { itemClass: 'Body Armour', pools: ['energyShield'], divisor: 1, percent: 5 } }] },
    ] });
  assert.equal(result.resources.life.value, 107);
});
