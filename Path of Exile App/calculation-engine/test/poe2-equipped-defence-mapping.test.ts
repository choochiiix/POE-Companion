import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { equippedDefenceIncrease, equippedDefenceIncreases } from '../poe2/equipped-defence-mapping.ts';

test('pinned equipped shield and focus increases apply only to their matching item', () => {
  const catalog = JSON.parse(readFileSync(new URL('../../renderer/public/poe2/items/items.json', import.meta.url), 'utf8')) as {
    mods: { id: string; stats: { id: string; min: number; max: number }[] }[];
  };
  const rows = ['JewelShieldDefences', 'JewelRadiusShieldDefences', 'JewelFocusEnergyShield',
    'JewelRadiusFocusEnergyShield'].map(id => {
    const row = catalog.mods.find(mod => mod.id === id);
    assert.ok(row, id);
    return row.stats[0]!;
  });
  for (const row of rows) for (const value of [row.min, row.max]) {
    const mapped = equippedDefenceIncrease(row.id, value);
    assert.ok(mapped);
    const increases = [mapped];
    assert.deepEqual(equippedDefenceIncreases(increases, 'Body Armour'), {});
    if (mapped.itemClass === 'Shield') {
      assert.deepEqual(equippedDefenceIncreases(increases, 'Shield'), { armour: value, evasion: value, energyShield: value });
      assert.deepEqual(equippedDefenceIncreases(increases, 'Focus'), {});
    } else {
      assert.deepEqual(equippedDefenceIncreases(increases, 'Focus'), { energyShield: value });
      assert.deepEqual(equippedDefenceIncreases(increases, 'Shield'), {});
    }
  }
});

test('equipped increases combine additively and reject unknown or nonfinite values', () => {
  const first = equippedDefenceIncrease('energy_shield_from_focus_+%', 20)!;
  const second = equippedDefenceIncrease('energy_shield_from_focus_+%', -5)!;
  assert.deepEqual(equippedDefenceIncreases([first, second], 'Focus'), { energyShield: 15 });
  assert.equal(equippedDefenceIncrease('energy_shield_from_focus_+%', NaN), undefined);
  assert.equal(equippedDefenceIncrease('local_energy_shield_+%', 20), undefined);
});
