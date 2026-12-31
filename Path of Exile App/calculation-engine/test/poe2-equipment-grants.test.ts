import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePoe2Item, resolvePoe2ItemGrantedSkills } from '../poe2/equipment.ts';

const spearThrow = 'Metadata/Items/Gem/SkillGemPlayerDefaultSpearThrow';

test('Hardwood Spear exact display implicit resolves the pinned Spear Throw grant', () => {
  const line = { id: 'SpearImplicitDisplaySpearThrow1', text: 'Grants Skill: Spear Throw' };
  assert.deepEqual(resolvePoe2ItemGrantedSkills([line]), [spearThrow]);
  const item = resolvePoe2Item({ sourceId: 'weapon-set-1:main-hand', slot: 'main-hand', implicit: [line] });
  assert.deepEqual(item.grantedSkillIds, [spearThrow]);
  assert.deepEqual(item.modifiers, []);
  assert.deepEqual(item.properties, {});
  assert.deepEqual(item.damage, {});
});

test('display wording alone and unfamiliar grants do not resolve a skill', () => {
  assert.deepEqual(resolvePoe2ItemGrantedSkills([
    { id: 'unknown-implicit', text: 'Grants Skill: Spear Throw' },
    { id: 'SpearImplicitDisplaySpearThrow1', text: 'Grants Skill: An unfamiliar skill' },
    { text: 'Grants Skill: Spear Throw' },
  ]), []);
});
