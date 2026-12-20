import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveSupportDamageEffect } from './support-damage-effects.ts';
import { resolveSupportEffect } from './support-effects.ts';

test('source identity, value and selected delivery determine scoped support damage', () => {
  const area = { text: 'Supported Skills deal 30% more Area Damage',
    sourceIds: ['support_area_concentrate_area_damage_+%_final'],
    valuesById: { 'support_area_concentrate_area_damage_+%_final': 30 } };
  assert.deepEqual(resolveSupportDamageEffect(area, 'a', ['Spell', 'Area']),
    [{ id: 'a', stat: 'damage', kind: 'MORE', value: 30 }]);
  assert.deepEqual(resolveSupportDamageEffect(area, 'a', ['Spell']), []);
  assert.equal(resolveSupportDamageEffect({ ...area, text: area.text.replace('30', '40') }, 'a', ['Area']), undefined);
  assert.equal(resolveSupportDamageEffect({ ...area, sourceIds: ['conditional_area'] }, 'a', ['Area']), undefined);
  const melee = { text: 'Supported Skills deal 35% more Melee Physical Damage',
    sourceIds: ['support_melee_physical_damage_+%_final'],
    valuesById: { 'support_melee_physical_damage_+%_final': 35 } };
  assert.equal(resolveSupportDamageEffect(melee, 'm', ['Melee'])?.[0]?.stat, 'physicalDamage');
  assert.deepEqual(resolveSupportDamageEffect(melee, 'm', ['Melee', 'Travel']), []);
});

test('pinned Heavy Swing applies to Armour Breaker but not the Travel hit of Skewer', () => {
  const { gems } = JSON.parse(readFileSync('renderer/public/poe2/skills/data.json', 'utf8'));
  const find = (name: string) => gems.find((gem: { name: string }) => gem.name === name);
  const support = find('Heavy Swing').skillDefinitions[0].statSets[0].staticLines;
  const armourTypes = find('Armour Breaker').skillDefinitions[0].types;
  const skewerTypes = find('Skewer').skillDefinitions[0].types;
  assert.equal(resolveSupportDamageEffect(support[0], 'heavy', armourTypes)?.[0]?.value, 35);
  assert.deepEqual(resolveSupportDamageEffect(support[0], 'heavy', skewerTypes), []);
  for (const types of [armourTypes, skewerTypes]) {
    assert.equal(types.includes('Attack'), true);
    assert.equal(resolveSupportEffect(support[1], 'heavy')?.[0]?.value, -10);
  }
});
