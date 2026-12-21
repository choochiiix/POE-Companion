import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  isSmallPassiveForEffect, parseSmallPassiveSkillEffect, resolveSmallPassiveSkillEffect,
  scaleSmallPassiveModifier,
} from '../poe2/small-passive-effect.ts';

test('Hulking Form applies to ordinary small nodes only in its active set', () => {
  const treeData = JSON.parse(readFileSync(
    new URL('../../renderer/public/poe2/tree/tree.json', import.meta.url), 'utf8',
  ));
  const tree = { allocatedNodeIds: ['30115'], nodeWeaponSets: { '30115': [2] } };
  const input = { treeData, tree, className: 'Warrior', weaponSet: 2 };
  assert.equal(resolveSmallPassiveSkillEffect(input), 50);
  assert.equal(resolveSmallPassiveSkillEffect({ ...input, weaponSet: 1 }), 0);
  assert.equal(isSmallPassiveForEffect(treeData.nodes['30115']), false);
  assert.equal(isSmallPassiveForEffect({ type: 'small', ascendancyName: 'Titan' }), false);
  assert.equal(isSmallPassiveForEffect({ type: 'attribute', isGenericAttribute: true }), false);
  assert.equal(isSmallPassiveForEffect({ type: 'small' }), true);
  assert.equal(parseSmallPassiveSkillEffect('50% increased effect of [SmallPassive|Small Passive] Skills'), 50);
});

test('small passive scaling uses source-mod precision and truncation', () => {
  const mod = { id: 'life', stat: 'life' as const, kind: 'BASE' as const, value: 5 };
  assert.equal(scaleSmallPassiveModifier(mod, 50).value, 7);
  assert.equal(scaleSmallPassiveModifier({ ...mod, value: -5 }, 50).value, -7);
  assert.equal(scaleSmallPassiveModifier({ ...mod, stat: 'critChance', value: 0.75 }, 50).value, 1.12);
  assert.equal(scaleSmallPassiveModifier({ ...mod, value: 0.75 }, 50).value, 1.1);
  assert.equal(scaleSmallPassiveModifier(mod, 0), mod);
});
