import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adaptPoe2Build } from './calculations-adapter.ts';
import { calculatePoe2 } from '../../../../calculation-engine/poe2/index.ts';

const catalog = JSON.parse(readFileSync(new URL('../../../public/poe2/items/items.json', import.meta.url), 'utf8')) as {
  bases: { id: string; itemClass: string; baseStats: Record<string, number> }[];
  mods: { id: string; text: string; stats: { id: string; min: number; max: number }[] }[];
};

function roll(id: string, value: number) {
  const mod = catalog.mods.find(row => row.id === id)!;
  const stat = mod.stats[0]!;
  assert.ok(value >= stat.min && value <= stat.max);
  return { id, stats: [{ id: stat.id, value }] };
}

test('pinned shield and focus jewel increases apply to matching resolved equipment only', () => {
  const shield = catalog.bases.find(row => row.itemClass === 'CrestShield' && row.baseStats.energy_shield)!;
  const focus = catalog.bases.find(row => row.itemClass === 'Focus')!;
  const shieldMod = roll('JewelShieldDefences', 20);
  const focusMod = roll('JewelFocusEnergyShield', 32);
  const global = roll('JewelEnergyShield', 15);
  for (const [base, expected] of [
    [shield, Math.round(shield.baseStats.energy_shield! * 1.35)],
    [focus, Math.round(focus.baseStats.energy_shield! * 1.47)],
  ] as const) {
    const input = adaptPoe2Build({
      baseStats: { energyShield: 0, armour: 0 },
      equipment: {
        'off-hand': { baseId: base.id },
        ring: { explicitMods: [shieldMod, focusMod, global] },
      },
    }, { items: catalog });
    const result = calculatePoe2(input);
    assert.equal(result.resources.energyShield.value, expected);
  }
});

test('pinned shield-conditioned attack passive follows the active weapon set', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const skills = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
  const sword = catalog.bases.find(row => row.itemClass === 'One Hand Sword')!;
  const shield = catalog.bases.find(row => row.itemClass === 'CrestShield')!;
  const build = {
    weaponSet: 1, weaponSets: { '1': { 'main-hand': { baseId: sword.id }, 'off-hand': { baseId: shield.id } },
      '2': { 'main-hand': { baseId: sword.id } } },
    tree: { allocatedNodeIds: ['6689'] },
    poe2Skills: [{ skillId: skills.gems.find((gem: { name: string }) => gem.name === 'Armour Breaker').id, selected: true }],
  };
  const withShield = adaptPoe2Build(build, { items: catalog, tree, skills });
  const withoutShield = adaptPoe2Build({ ...build, weaponSet: 2 }, { items: catalog, tree, skills });
  assert.equal(withShield.sources.find(row => row.id === 'passive:6689')?.modifiers[0]?.value, 10);
  assert.deepEqual(withoutShield.sources.find(row => row.id === 'passive:6689')?.modifiers, []);
});

test('pinned body armour passive scales the body item and leaves the helmet unchanged', () => {
  const tree = JSON.parse(readFileSync(new URL('../../../public/poe2/tree/tree.json', import.meta.url), 'utf8'));
  const build = { baseStats: { armour: 0, energyShield: 0 }, equipment: {
    'body-armour': { itemClass: 'Body Armour', baseStats: { armour: 100, energyShield: 50 } },
    helmet: { itemClass: 'Helmet', baseStats: { armour: 20, energyShield: 10 } },
  }, tree: { allocatedNodeIds: ['5728'] } };
  const result = calculatePoe2(adaptPoe2Build(build, { tree }));
  assert.equal(result.resources.armour.value, 180);
  assert.equal(result.resources.energyShield.value, 90);
});
