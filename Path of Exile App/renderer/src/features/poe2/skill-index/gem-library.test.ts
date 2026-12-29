import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { SkillsSnapshot } from '../skills-types.ts';
import { equippedSkillIds, indexGemLibrary } from './gem-library.ts';

const source = new URL('../../../../public/poe2/skills/data.json', import.meta.url);
const { gems }: SkillsSnapshot = JSON.parse(readFileSync(source, 'utf8'));
const library = indexGemLibrary(gems);

test('the gem library splits all non-placeholder skills into two disjoint sets without supports', () => {
  const ids = [...library.active, ...library.spirit].map(gem => gem.id);
  const skills = gems.filter(gem => gem.kind === 'active' && gem.name !== 'Coming Soon');
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(new Set(ids), new Set(skills.map(gem => gem.id)));
  const names = new Set(library.active.map(gem => gem.name));
  assert.deepEqual(library.spirit.filter(gem => names.has(gem.name)).map(gem => gem.name), []);
  for (const name of ['Charged Staff', 'Hand of Chayula', 'Skeletal Sniper', 'Ancestral Warrior Totem']) {
    assert.ok(library.active.some(gem => gem.name === name), name);
    assert.ok(!library.spirit.some(gem => gem.name === name), name);
  }
  for (const name of ['Trinity', 'Ghost Dance', 'Herald of Ice', 'Herald of Thunder', 'Cast on Dodge']) {
    assert.ok(library.spirit.some(gem => gem.name === name), name);
    assert.ok(!library.active.some(gem => gem.name === name), name);
  }
  const quarterstaff = library.spirit.filter(gem => gem.craftingTypes?.includes('Quarterstaff'));
  assert.equal(quarterstaff.length, 9);
  assert.ok(quarterstaff.every(gem => gem.tags.includes('persistent')));
});

test('equipped skills are scoped to the active set, include socketed skills once and omit links', () => {
  const rows = [
    { skillId: 'trigger', weaponSet: 2, socketedSkillIds: ['spark', 'nova'], supports: ['support'] },
    { skillId: 'spark', weaponSet: 2, enabled: false },
    { skillId: 'wall', weaponSet: 2, selected: false },
    { skillId: 'staff', weaponSet: 1, selected: true },
  ];
  assert.deepEqual([...equippedSkillIds(rows, 2)], ['trigger', 'spark', 'nova', 'wall']);
  assert.deepEqual([...equippedSkillIds(rows, 1)], ['staff']);
  assert.equal(equippedSkillIds(rows, 3).size, 0);
});
