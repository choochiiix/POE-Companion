import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/engine.ts';

test('pinned resistance passives transform specific item rolls without copying generic elemental rolls', () => {
  const pinned = JSON.parse(readFileSync(new URL(
    '../../../../data-sources/poe2/tree/source-1.0.0/data.json', import.meta.url), 'utf8'));
  const nodes = Object.fromEntries([57959, 59759, 48537].map(id =>
    [String(id), { id: String(id), stats: pinned.nodes[id].stats }]));
  const input = adaptPoe2Build({
    className: 'Warrior', level: 1,
    tree: { allocatedNodeIds: ['57959', '59759', '48537'] },
    equipment: { ring: { explicitMods: [
      { stats: [{ id: 'base_fire_damage_resistance_%', value: 21 }] },
      { stats: [{ id: 'base_resist_all_elements_%', value: 12 }] },
      { stats: [{ id: 'base_chaos_damage_resistance_%', value: 13 }] },
      { stats: [{ id: 'base_maximum_fire_damage_resistance_%', value: 2 }] },
      { stats: [{ id: 'additional_maximum_all_elemental_resistances_%', value: 1 }] },
    ] } },
  }, { tree: { nodes } });
  const result = calculatePoe2(input);
  assert.equal(result.resistances.fire.total, 33);
  assert.equal(result.resistances.cold.total, 22);
  assert.equal(result.resistances.lightning.total, 22);
  assert.equal(result.resistances.chaos.total, 26);
  assert.equal(result.resistances.fire.maximum, 78);
  assert.equal(result.resistances.cold.maximum, 78);
  assert.equal(result.resistances.lightning.maximum, 78);
  assert.equal(result.resistances.chaos.maximum, 85);
});
