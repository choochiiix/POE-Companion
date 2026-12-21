import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import type { Poe2CalculationInput } from '../poe2/model.ts';

const input: Poe2CalculationInput = {
  version: 1, ruleset: poe2Rules.id, pools: { energyShield: 10, armour: 0 },
  sources: [
    { id: 'shield', kind: 'equipment', modifiers: [
      { id: 'es', stat: 'energyShield', kind: 'BASE', value: 100, equipmentDefence: { itemClass: 'Shield', itemId: 'shield' } },
      { id: 'armour', stat: 'armour', kind: 'BASE', value: 80, equipmentDefence: { itemClass: 'Shield', itemId: 'shield' } },
    ] },
    { id: 'focus', kind: 'equipment', modifiers: [
      { id: 'es', stat: 'energyShield', kind: 'BASE', value: 50, equipmentDefence: { itemClass: 'Focus', itemId: 'focus' } },
    ] },
    { id: 'body', kind: 'equipment', modifiers: [
      { id: 'es', stat: 'energyShield', kind: 'BASE', value: 200, equipmentDefence: { itemClass: 'Other', itemId: 'body' } },
      { id: 'flat', stat: 'energyShield', kind: 'BASE', value: 20 },
    ] },
    { id: 'tree', kind: 'passive', modifiers: [
      { id: 'global', stat: 'energyShield', kind: 'INC', value: 50 },
      { id: 'more', stat: 'energyShield', kind: 'MORE', value: 20 },
      { id: 'shield-es', stat: 'energyShield', kind: 'INC', value: 30, equippedDefenceClass: 'Shield' },
      { id: 'shield-es-2', stat: 'energyShield', kind: 'INC', value: -10, equippedDefenceClass: 'Shield' },
      { id: 'focus-es', stat: 'energyShield', kind: 'INC', value: 40, equippedDefenceClass: 'Focus' },
      { id: 'shield-armour', stat: 'armour', kind: 'INC', value: 30, equippedDefenceClass: 'Shield' },
    ] },
  ],
};

test('equipped defence increases join global increases for matching item properties only', () => {
  const result = calculatePoe2(input);
  assert.equal(result.resources.energyShield.value, Math.round(
    (10 + 20 + 200) * 1.5 * 1.2 + 100 * 1.7 * 1.2 + 50 * 1.9 * 1.2,
  ));
  assert.equal(result.resources.armour.value, 104);
  const inactive = calculatePoe2({ ...input, sources: input.sources.filter(source => source.id !== 'shield') });
  assert.equal(inactive.resources.energyShield.value, Math.round((10 + 20 + 200) * 1.5 * 1.2 + 50 * 1.9 * 1.2));
});

test('invalid scoped defence modifiers are rejected', () => {
  for (const modifier of [
    { id: 'bad', stat: 'life', kind: 'INC', value: 20, equippedDefenceClass: 'Shield' },
    { id: 'bad', stat: 'armour', kind: 'BASE', value: 20, equippedDefenceClass: 'Shield' },
    { id: 'bad', stat: 'armour', kind: 'INC', value: 20, equipmentDefence: { itemClass: 'Shield', itemId: 'x' } },
  ]) {
    assert.throws(() => calculatePoe2({ ...input, sources: [{
      id: 'invalid', kind: 'equipment', modifiers: [modifier as never],
    }] }), TypeError);
  }
});
