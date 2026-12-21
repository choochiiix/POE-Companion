import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapBaseCritArmourScope } from '../poe2/base-crit-armour-scope.ts';

test('spell base critical chance replaces the base before increases', () => {
  const override = mapBaseCritArmourScope('[Base] Critical Hit Chance for [Spells] is 15%', 'override')!;
  const sources = [{ id: 'tree', kind: 'passive' as const, modifiers: [
    ...override, { id: 'inc', stat: 'critChance' as const, kind: 'INC' as const, value: 100 },
  ] }];
  const input = { version: 1 as const, ruleset: poe2Rules.id, pools: {}, sources,
    skill: { id: 'hit', kind: 'spell' as const, baseCritChance: 5,
      damage: { fire: { min: 10, max: 10 } } } };
  assert.equal(calculatePoe2(input).offence?.criticalChance, 30);
  const { baseCritChance: _baseCritChance, ...withoutBaseCrit } = input.skill;
  assert.equal(calculatePoe2({ ...input, skill: withoutBaseCrit }).offence?.criticalChance, 30);
  assert.equal(calculatePoe2({ ...input, skill: { ...input.skill, kind: 'attack' } }).offence?.criticalChance, 10);
  assert.equal(mapBaseCritArmourScope('Base Critical Hit Chance for Spells is 101%', 'bad'), undefined);
});

test('slot-scoped more multiplies only matching item after global increases', () => {
  const scoped = mapBaseCritArmourScope('50% more Armour from Equipped Body Armour', 'more')!;
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { armour: 0 },
    sources: [
      { id: 'body', kind: 'equipment', modifiers: [{ id: 'body', stat: 'armour', kind: 'BASE', value: 100,
        equipmentDefence: { itemClass: 'Body Armour', itemId: 'body' } }] },
      { id: 'helm', kind: 'equipment', modifiers: [{ id: 'helm', stat: 'armour', kind: 'BASE', value: 200,
        equipmentDefence: { itemClass: 'Helmet', itemId: 'helm' } }] },
      { id: 'tree', kind: 'passive', modifiers: [...scoped,
        { id: 'inc', stat: 'armour', kind: 'INC', value: 50 },
        { id: 'global-more', stat: 'armour', kind: 'MORE', value: 20 }] },
    ] });
  assert.equal(result.resources.armour.value, 630);
  assert.equal(mapBaseCritArmourScope('50% more Armour from Equipped Body Armour while moving', 'bad'), undefined);
});
