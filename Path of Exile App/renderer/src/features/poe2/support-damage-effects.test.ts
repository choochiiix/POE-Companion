import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSupportDamageEffect } from './support-damage-effects.ts';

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
