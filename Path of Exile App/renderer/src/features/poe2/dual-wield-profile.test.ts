import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { selectedDualWieldProfile } from './dual-wield-profile.ts';

const data = JSON.parse(readFileSync(new URL('../../../public/poe2/skills/data.json', import.meta.url), 'utf8'));
function source(id: string) {
  const gem = data.gems.find((g: { skillDefinitions?: Array<{ id: string }> }) =>
    g.skillDefinitions?.some(s => s.id === id));
  assert.ok(gem);
  const definition = gem.skillDefinitions.find((s: { id: string }) => s.id === id);
  return { definition, set: definition.statSets[0], level: definition.statSets[0].levels[19], gemId: gem.id };
}
const hand = { itemClass: 'One Hand Mace', damage: { physical: { min: 10, max: 20 } },
  baseTime: 0.5, baseCritChance: 5, accuracy: 20, weaponBaseAccuracy: 20 };

test('Armour Breaker uses both eligible maces and the dual-wield speed source', () => {
  const { definition, set, level } = source('armour_breaker');
  const profile = selectedDualWieldProfile(definition, set, level, hand, { ...hand, baseTime: 1 }, ['One Hand Mace']);
  assert.ok(profile);
  assert.equal(profile.mode, 'alternating');
  assert.equal(profile.mainHand.baseTime, 0.65);
  assert.equal(profile.offHand.baseTime, 1.15);
  assert.ok(Math.abs(profile.mainHand.baseSpeedModifier! - 30) < 1e-9);
  assert.equal(selectedDualWieldProfile(definition, set, level, hand,
    { ...hand, itemClass: 'Dagger' }, ['One Hand Mace']), undefined);
  assert.equal(selectedDualWieldProfile(definition, set, level, hand, hand, []), undefined);
});

test('default attacks require matching source and reject unresolved delivery', () => {
  const { definition, set, level, gemId } = source('player_melee_1hmace');
  const resolve = (d = definition) => selectedDualWieldProfile(d, set, level, hand, hand, ['One Hand Mace'], gemId);
  assert.ok(resolve());
  assert.equal(resolve({ ...definition, types: [...definition.types, 'Channel'] }), undefined);
  assert.equal(selectedDualWieldProfile(definition, set, level, hand, hand, ['One Hand Mace']), undefined);
  assert.equal(selectedDualWieldProfile(definition, set, level, { ...hand, baseTime: 0 }, hand,
    ['One Hand Mace'], gemId), undefined);
});

import { selectedDualWieldDamageMore } from './dual-wield-profile.ts';

test('separate-hit skills require paired source damage and exact eligible hands', () => {
  for (const [id, itemClass, more] of [
    ['boneshatter', 'One Hand Mace', -30], ['viper_strike', 'Dagger', -30],
    ['vipers_bite', 'Dagger', -35], ['engage', 'One Hand Sword', -35],
  ] as const) {
    const { definition, set } = source(id);
    for (const level of set.levels) {
      const weapon = { ...hand, itemClass };
      const profile = selectedDualWieldProfile(definition, set, level, weapon, weapon, [itemClass]);
      assert.ok(profile, id);
      assert.equal(profile.mode, 'separate-hits', id);
      assert.equal(selectedDualWieldDamageMore(set, level), more, id);
      assert.equal(selectedDualWieldProfile(definition, definition.statSets[1], level,
        weapon, weapon, [itemClass]), undefined);
      assert.equal(selectedDualWieldProfile(definition, set, level, weapon,
        { ...weapon, itemClass: 'Claw' }, [itemClass, 'Claw']), undefined);
    }
    const broken = { ...set, staticLines: set.staticLines.map((line: { sourceIds: string[] }) =>
      line.sourceIds.includes('active_skill_damage_+%_final_while_dual_wielding')
        ? { ...line, valuesById: {} } : line) };
    assert.equal(selectedDualWieldDamageMore(broken, set.levels[0]), undefined);
    assert.equal(selectedDualWieldProfile(definition, broken, set.levels[0],
      { ...hand, itemClass }, { ...hand, itemClass }, [itemClass]), undefined);
  }
});
