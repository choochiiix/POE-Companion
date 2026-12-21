import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapJewelleryBonusEffect } from '../poe2/jewellery-bonus-effect.ts';

test('ring and amulet bonuses scale independently of other equipment', () => {
  const effect = mapJewelleryBonusEffect('25% increased bonuses gained from Equipped Rings and Amulets', 'effect')!;
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { life: 100 },
    sources: [
      { id: 'ring', kind: 'equipment', equipmentBaseClass: 'Ring',
        modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 11 }] },
      { id: 'amulet', kind: 'equipment', equipmentBaseClass: 'Amulet',
        modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 10 }] },
      { id: 'belt', kind: 'equipment', equipmentBaseClass: 'Belt',
        modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 20 }] },
      { id: 'tree', kind: 'passive', modifiers: effect },
    ] });
  assert.equal(result.resources.life.value, 145);
  assert.notEqual(result.validity['resources.life']?.status, 'unsupported');
  assert.equal(mapJewelleryBonusEffect('25% increased bonuses gained from Equipped Rings and Amulets while moving', 'bad'), undefined);
});

test('ring bonuses remain usable when the effect is absent', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { life: 100 },
    sources: [{ id: 'ring', kind: 'equipment', equipmentBaseClass: 'Ring',
      modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 11 }] }] });
  assert.equal(result.resources.life.value, 111);
  assert.notEqual(result.validity['resources.life']?.status, 'unsupported');
});

test('unscalable jewellery modifiers block only affected metrics', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { life: 100, mana: 50 },
    sources: [
      { id: 'ring', kind: 'equipment', equipmentBaseClass: 'Ring',
        modifiers: [{ id: 'life', stat: 'life', kind: 'BASE', value: 10,
          perAttribute: { attribute: 'strength', divisor: 10 } }] },
      { id: 'tree', kind: 'passive', modifiers: [{ id: 'effect', stat: 'jewelleryEffect', kind: 'INC', value: 25 }] },
    ] });
  assert.equal(result.validity['resources.life']?.status, 'unsupported');
  assert.notEqual(result.validity['resources.mana']?.status, 'unsupported');
});
