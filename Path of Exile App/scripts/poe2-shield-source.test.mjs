import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shieldSourceFields } from './poe2-shield-source.mjs';

const raw = JSON.parse(readFileSync(new URL('../data-sources/poe2/skills/raw/skills.json', import.meta.url), 'utf8'));

test('shield source fields preserve exact indexed values at multiple levels', () => {
  for (const key of ['ResonatingShieldPlayer', 'ShieldChargePlayer', 'ShieldThrowPlayer', 'FortifyingCryShockwavePlayer']) {
    const set = raw[key].stat_sets[0];
    for (const level of [1, 10, 20]) {
      const source = set.per_level[level];
      const fields = shieldSourceFields(set, source);
      assert.ok(fields.basePhysicalOffHand);
      assert.ok(fields.shieldPhysicalPerInterval);
      for (const [index, id] of fields.shieldPhysicalPerInterval.ids.entries()) {
        const statIndex = set.static.stats.findIndex(stat => stat.id === id);
        const value = source.stats[statIndex]?.value ?? set.static.stats[statIndex].value;
        assert.equal(index === 0 ? fields.shieldPhysicalPerInterval.min : fields.shieldPhysicalPerInterval.max, value);
      }
      const minIndex = set.static.stats.findIndex(stat => stat.id === 'off_hand_weapon_minimum_physical_damage');
      assert.equal(fields.basePhysicalOffHand.min, source.stats[minIndex].value);
    }
  }
});

test('incomplete, invalid and duplicate source pairs are omitted', () => {
  const min = 'off_hand_weapon_minimum_physical_damage';
  const max = 'off_hand_weapon_maximum_physical_damage';
  assert.deepEqual(shieldSourceFields({ static: { stats: [{ id: min, value: 4 }] } }, {}), {});
  assert.deepEqual(shieldSourceFields({ static: { stats: [
    { id: min, value: 4 }, { id: min, value: 4 }, { id: max, value: 6 },
  ] } }, {}), {});
  assert.deepEqual(shieldSourceFields({ static: { stats: [
    { id: min, value: 8 }, { id: max, value: 6 },
  ] } }, {}), {});
});
