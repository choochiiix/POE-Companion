import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolvePoe2EquipmentGrant, resolvePoe2GemRequirements } from '../poe2/gem-requirements.ts';

test('socketed gems require exact level and weights; mismatched sources remain unknown', () => {
  const evidence = { selectedSkillId: 'IceNovaPlayer',
    source: { id: 'Metadata/Items/Gems/SkillGemIceNova', skillId: 'IceNovaPlayer', kind: 'socketed-gem' as const },
    requiredLevel: 10, weights: { strength: 0, dexterity: 0, intelligence: 100 } };
  assert.deepEqual(resolvePoe2GemRequirements(evidence), {
    requiredLevel: 10, requiredAttributes: { strength: 0, dexterity: 0, intelligence: 21 }, requirementsKnown: true,
  });
  const { requiredLevel: _level, ...withoutLevel } = evidence;
  assert.equal(resolvePoe2GemRequirements(withoutLevel).requirementsKnown, false);
  assert.equal(resolvePoe2GemRequirements({ ...evidence, weights: {} }).requirementsKnown, false);
  assert.equal(resolvePoe2GemRequirements({ ...evidence, selectedSkillId: 'Other' }).requirementsKnown, false);
});

test('only an identified grant avoids socketed gem requirements', () => {
  const evidence = { selectedSkillId: 'grant', source: { id: 'item', skillId: 'grant', kind: 'equipment-grant' as const } };
  assert.deepEqual(resolvePoe2GemRequirements(evidence), { requirementsKnown: true });
  assert.equal(resolvePoe2GemRequirements({ selectedSkillId: 'grant' }).requirementsKnown, false);
  assert.equal(resolvePoe2GemRequirements({ ...evidence, source: { ...evidence.source, skillId: 'other' } }).requirementsKnown, false);
});

test('pinned wand grant requires exact active base and granted skill identity', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const bases = read('../../data-sources/poe2/items/raw/base_items.json');
  const gems = read('../../data-sources/poe2/skills/raw/skill_gems.json');
  const baseId = 'Metadata/Items/Weapons/OneHandWeapons/Wands/FourWand1';
  const gemId = 'Metadata/Items/Gems/SkillGemChaosbolt';
  const selectedSkillId = gems[gemId].grants_skills[0];
  const evidence = { itemId: 'wand-instance', baseId, active: true,
    base: { id: baseId, skillsGranted: bases[baseId].skills_granted }, gemId,
    gemGrantIds: gems[gemId].grants_skills, selectedSkillId };
  assert.deepEqual(resolvePoe2EquipmentGrant(evidence), {
    id: 'wand-instance', skillId: selectedSkillId, kind: 'equipment-grant',
  });
  assert.equal(resolvePoe2EquipmentGrant({ ...evidence, active: false }), undefined);
  assert.equal(resolvePoe2EquipmentGrant({ ...evidence, selectedSkillId: 'other' }), undefined);
  assert.equal(resolvePoe2EquipmentGrant({ ...evidence, baseId: 'other' }), undefined);
  assert.equal(resolvePoe2EquipmentGrant({ ...evidence, gemId: 'other' }), undefined);
});
