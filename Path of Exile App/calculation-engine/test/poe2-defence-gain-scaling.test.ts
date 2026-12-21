import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePoe2, poe2Rules } from '../poe2/index.ts';
import { mapDefenceGainScaling } from '../poe2/defence-gain-scaling.ts';

const tree = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8'));
const gain = mapDefenceGainScaling('Gain 10% of [Evasion|Evasion Rating] as extra Armour', 'gain')!;

test('gained Armour uses pre-global Evasion bases and target slot increases', () => {
  assert.equal(mapDefenceGainScaling(tree.nodes['17150'].stats[0], 'source')?.[0]?.value, 8);
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { evasion: 100, armour: 0 },
    sources: [
      { id: 'body', kind: 'equipment', equipmentClass: 'Body Armour', defenceKnown: true, modifiers: [
        { id: 'body-evasion', stat: 'evasion', kind: 'BASE', value: 200,
          equipmentDefence: { itemClass: 'Body Armour', itemId: 'body' } },
      ] },
      { id: 'tree', kind: 'passive', modifiers: [...gain,
        { id: 'evasion-inc', stat: 'evasion', kind: 'INC', value: 100 },
        { id: 'armour-inc', stat: 'armour', kind: 'INC', value: 50 },
        { id: 'body-armour-inc', stat: 'armour', kind: 'INC', value: 100, equippedDefenceClass: 'Body Armour' },
      ] },
    ] });
  assert.equal(result.resources.evasion.value, 600);
  // Global base: 10 × 1.5. Body Armour base: 20 × (1 + 0.5 + 1).
  assert.equal(result.resources.armour.value, 65);
});

test('unknown Evasion gates Armour and unsupported inverse text stays unknown', () => {
  const result = calculatePoe2({ version: 1, ruleset: poe2Rules.id, pools: { armour: 100 },
    sources: [{ id: 'tree', kind: 'passive', modifiers: gain }] });
  assert.equal(result.validity['resources.armour']?.status, 'unsupported');
  assert.equal(mapDefenceGainScaling('Gain 10% of Armour as extra Evasion Rating', 'inverse'), undefined);
});
