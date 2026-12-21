import assert from 'node:assert/strict';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapSpiritSourceFlag } from '../poe2/spirit-source-flags.ts';

test('equipment suppression removes only equipment flat Spirit', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    character: { level: 1, baseSpirit: 20 },
    sources: [
      { id: 'gear', kind: 'equipment', modifiers: [
        { id: 'flat', stat: 'spirit', kind: 'BASE', value: 100 },
        { id: 'inc', stat: 'spirit', kind: 'INC', value: 50 },
      ] },
      { id: 'tree', kind: 'passive', modifiers: [
        { id: 'flat', stat: 'spirit', kind: 'BASE', value: 10 },
        ...mapSpiritSourceFlag('Cannot gain Spirit from Equipment', 'flag')!,
      ] },
    ],
  });
  assert.equal(result.resources.spirit.value, 45);
});

test('no Spirit overrides base, gear, increases and unknown reward state', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: {},
    character: { level: 1, baseSpirit: 20 },
    sources: [
      { id: 'gear', kind: 'equipment', modifiers: [{ id: 'flat', stat: 'spirit', kind: 'BASE', value: 100 }] },
      { id: 'tree', kind: 'passive', modifiers: [
        { id: 'inc', stat: 'spirit', kind: 'INC', value: 50 },
        ...mapSpiritSourceFlag('You have no [Spirit]', 'flag')!,
      ] },
    ],
  });
  assert.equal(result.resources.spirit.value, 0);
  assert.equal(result.validity['resources.spirit']?.status, 'verified');
  assert.equal(result.reservation.capacity.value, 0);
  assert.equal(mapSpiritSourceFlag('You have no Spirit while moving', 'flag'), undefined);
});
